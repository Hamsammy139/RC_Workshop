/* ============================================================
   STL EXPORT (binary), identical convention to insert-designer:
   normals recomputed per triangle from vertex winding.
   ============================================================ */
function exportSTL(pos,name){ return Shell.saveSTL(pos,name); }
/* v0.33.0 (Skid_Pocket_Width_and_Screw_Hint_Spec.md C7/C8): a fresh slider's M3 holes match the skid (Ø3.3, counterbore 6.2 × 3.4).
   The older browser checks compare the fresh page with earlier pages, so helpers.js offline() opens them with the earlier
   values ({ oldM3Fresh: false } opens with the real ones). */
const SL_OLD_M3={mountHoleDia:3.2,intBoltDia:3.2,frameHoleDia:3.2,endTabHoleDia:3.2,skidTabBoltDia:3.4,skidTabCbDia:6.0,skidTabCbDepth:2.0,tabCounterboreDepth:3.4};
let tabThkWas=null; // v0.36.0: the tab thickness of the last build (the M3 counterbore depth follows it)
const slOldM3=()=>typeof window!=="undefined"&&!!window.__rssdOldM3Fresh;
if(slOldM3()) for(const k in SL_OLD_M3){ const e=document.getElementById("sl-"+k); if(e) e.value=SL_OLD_M3[k]; }

/* v0.38.0 (Slider_Underside_and_Drag_Spec.md D1): a fresh slider is 14 deep with an 8 degree edge slope and a 1.5 edge
   chamfer. The older browser checks keep the earlier values through the same kind of switch ({ oldUnderside: false }). */
const SL_OLD_UNDER={thicknessInboard:12,edgeSlope:0,edgeChamfer:0};
const slOldUnder=()=>typeof window!=="undefined"&&!!window.__rssdOldUnderside;
if(slOldUnder()) for(const k in SL_OLD_UNDER) $(k).value=SL_OLD_UNDER[k];

/* ============================================================
   UI WIRING (browser only, from here down)
   ============================================================ */

// blank-allowed numeric field (the 8 per-corner radius overrides): "" ->
// null (inherit the group's global radius, see resolveCornerRadii),
// anything else -> a number.
function numOrNull(id){ const v=$(id).value; return (v===""||v==null)?null:+v; }

function readP(){
  const P=undersideNormalizeP(flatNormalizeP({
    chassisWidth:+$("chassisWidth").value, railSpacing:+$("railSpacing").value, wheelbase:+$("wheelbase").value,
    bodyWidth:+$("bodyWidth").value, bodyRockerHeight:+$("bodyRockerHeight").value,
    frontOverhang:+$("frontOverhang").value, rearOverhang:+$("rearOverhang").value,
    sliderLength:+$("sliderLength").value, sliderWidth:+$("sliderWidth").value,
    groundClearanceGap:+$("groundClearanceGap").value,
    mountHoleDia:+$("mountHoleDia").value, holeOffset:+$("holeOffset").value,
    bodyMountHolesEnabled:$("bodyMountHolesEnabled").checked,
    counterboreEnabled:$("counterboreEnabled").checked, counterboreDiameter:+$("counterboreDiameter").value,
    counterboreDepth:+$("counterboreDepth").value, counterboreScrewPreset:$("counterboreScrewPreset").value,
    mountStyle:$("mountStyle").value, mountAxis:$("mountAxis").value,
    mountPositions:mountPositions.slice(),
    thicknessFront:+$("thicknessFront").value, thicknessRear:+$("thicknessRear").value, thicknessPeak:+$("thicknessPeak").value,
    taperPeakPosition:+$("taperPeakPosition").value, taperSharpness:+$("taperSharpness").value,
    thicknessOutboard:+$("thicknessOutboard").value, thicknessInboard:+$("thicknessInboard").value,
    taperOrientation:$("taperOrientation").value, taperSide:$("taperSide").value,
    bossOD:+$("bossOD").value, insertMode:$("insertMode").checked, insertHoleDia:+$("insertHoleDia").value,
    bracketEnabled:$("bracketEnabled").checked, bracketLeg:+$("bracketLeg").value, bracketThick:+$("bracketThick").value,
    frameHoleDia:+$("frameHoleDia").value,
    mountTabEnabled:$("mountTabEnabled").checked, mountTabLengthMode:$("mountTabLengthMode").value,
    mountTabLength:+$("mountTabLength").value, mountTabOffsetX:+$("mountTabOffsetX").value,
    mountTabWidth:+$("mountTabWidth").value, mountTabThickness:+$("mountTabThickness").value,
    mountTabAngle:+$("mountTabAngle").value, mountTabHoleInset:+$("mountTabHoleInset").value,
    mountTabDropZ:+$("mountTabDropZ").value, mountTabBridgeGap:$("mountTabBridgeGap").checked,
    mountTabFlattenTop:$("mountTabFlattenTop").checked, mountTabFlattenBottom:$("mountTabFlattenBottom").checked,
    mountTabTopTilt:+$("mountTabTopTilt").value, mountTabBottomTilt:+$("mountTabBottomTilt").value,
    tabMountStyle:$("tabMountStyle").value,
    tabCounterboreEnabled:$("tabCounterboreEnabled").checked, tabCounterboreDiameter:+$("tabCounterboreDiameter").value,
    tabCounterboreDepth:+$("tabCounterboreDepth").value, tabCounterboreScrewPreset:$("tabCounterboreScrewPreset").value,
    tabMountPositions:tabMountPositions.slice(),
    wallPosition:$("wallPosition").value,
    roundCornersEnabled:$("roundCornersEnabled").checked,
    cornerRadiusBody:+$("cornerRadiusBody").value, cornerRadiusTab:+$("cornerRadiusTab").value,
    cornerRadiusBodyTopFront:numOrNull("cornerRadiusBodyTopFront"), cornerRadiusBodyTopRear:numOrNull("cornerRadiusBodyTopRear"),
    cornerRadiusBodyBottomFront:numOrNull("cornerRadiusBodyBottomFront"), cornerRadiusBodyBottomRear:numOrNull("cornerRadiusBodyBottomRear"),
    cornerRadiusTabTopFront:numOrNull("cornerRadiusTabTopFront"), cornerRadiusTabTopRear:numOrNull("cornerRadiusTabTopRear"),
    cornerRadiusTabBottomFront:numOrNull("cornerRadiusTabBottomFront"), cornerRadiusTabBottomRear:numOrNull("cornerRadiusTabBottomRear"),
    lipEnabled:$("lipEnabled").checked, lipSide:$("lipSide").value, lipEdge:$("lipEdge").value, lipDir:$("lipDir").value,
    lipHeight:+$("lipHeight").value, lipThickness:+$("lipThickness").value,
    lipAngleMode:$("lipAngleMode").value, lipAngle:+$("lipAngle").value, lipPivot:$("lipPivot").value, lipPivotX:+$("lipPivotX").value,
    lipHeightFront:+$("lipHeightFront").value, lipHeightRear:+$("lipHeightRear").value,
    lipAutoClearHoles:$("lipAutoClearHoles").checked&&$("bodyMountHolesEnabled").checked, lipCutoutZones:lipCutoutZones.slice(),
    rockFaceExtra:+$("rockFaceExtra").value, shoulderWidth:+$("shoulderWidth").value, contourFullness:+$("contourFullness").value,
    endShapeEnabled:$("endShapeEnabled").checked, endMirror:$("endMirror").checked,
    endCutAngleFront:+$("endCutAngleFront").value, endCutTipFront:+$("endCutTipFront").value,
    endCutAngleRear:+$("endCutAngleRear").value, endCutTipRear:+$("endCutTipRear").value,
    endCutSoft:+$("endCutSoft").value,
    frameMountStyle:$("frameMountStyle").value, intFrameSide:$("intFrameSide").value,
    intBoreStyle:$("intBoreStyle").value,
    railPattern:$("railPattern").value, railPatternSet:$("railPatternSet").value,
    railPatternAnchorX:+$("railPatternAnchorX").value, railPatternFlip:$("railPatternFlip").checked,
    railPatternMargin:+$("railPatternMargin").value,
    railPatternAlign:$("railPatternAlign").value, railPatternBodyRise:+$("railPatternBodyRise").value,
    intBoltDia:+$("intBoltDia").value, intHeadDia:+$("intHeadDia").value, intBoltHeight:+$("intBoltHeight").value,
    intSeatWall:+$("intSeatWall").value, intPadBoost:+$("intPadBoost").value, intPadLength:+$("intPadLength").value,
    intMountPositions:intMountPositions.slice(),
    intPadShape:$("intPadShape").value, intPadBlend:$("intPadBlend").value,
    intPadRamp:String($("intPadRamp").value||"auto").trim()||"auto", intPocketChamfer:+$("intPocketChamfer").value||0,
    taperCurve:$("taperCurve").value,
    planCornerFrontInboard:+$("planCornerFrontInboard").value, planCornerFrontOutboard:+$("planCornerFrontOutboard").value,
    planCornerRearInboard:+$("planCornerRearInboard").value, planCornerRearOutboard:+$("planCornerRearOutboard").value,
    fitCuts:fitCuts.map(c=>Object.assign({},c)),
    twoAngleOn:$("twoAngleOn").checked, edgeAngleRear:+$("edgeAngleRear").value, edgeAngleFront:+$("edgeAngleFront").value, edgeBendAt:+$("edgeBendAt").value,
    lipThicknessAuto:$("lipThicknessAuto").checked, endTabAuto:$("endTabAuto").checked,
    strapSlotsEnabled:$("strapSlotsEnabled").checked, strapSlotSide:(v=>v==="L"||v==="R"?v:"both")($("strapSlotSide").value), strapLayout:$("strapLayout").value, strapCount:+$("strapCount").value,
    strapSpacing:+$("strapSpacing").value, strapOffsetX:+$("strapOffsetX").value, strapSlotLength:+$("strapSlotLength").value,
    strapSlotWidth:+$("strapSlotWidth").value, strapSlotInset:+$("strapSlotInset").value,
    nozzle:+$("nozzle").value,
    flatBody:$("flatBody").checked, flatThickness:+$("flatThickness").value,
    lipConstWall:$("lipConstWall").checked, edgeChamfer:+$("edgeChamfer").value,
    endWallOn:$("endWallOn").checked, endWallEnd:$("endWallEnd").value, endWallThickness:+$("endWallThickness").value,
    endWallHeight:+$("endWallHeight").value||0,
    endTabOn:$("endTabOn").checked, endTabWidth:+$("endTabWidth").value, endTabHeight:+$("endTabHeight").value,
    endTabThickness:+$("endTabThickness").value, endTabProtrude:+$("endTabProtrude").value, endTabOffsetU:+$("endTabOffsetU").value,
    endTabHoleDia:+$("endTabHoleDia").value, endTabHoleHeight:+$("endTabHoleHeight").value,
    tabReinfMode:$("tabReinfMode").value, tabFilletOn:$("tabFilletOn").checked, tabFilletRadius:+$("tabFilletRadius").value,
    tabGussetOn:$("tabGussetOn").checked, tabGussetThickness:+$("tabGussetThickness").value, tabGussetHeight:+$("tabGussetHeight").value,
    tabGussetLength:+$("tabGussetLength").value, tabGussetPitch:+$("tabGussetPitch").value, tabGussetEnds:$("tabGussetEnds").checked,
    tabEmbedDeep:$("tabEmbedDeep").checked,
    undersideShape:$("undersideShape").value, edgeSlope:+$("edgeSlope").value, sideAngle:+$("sideAngle").value, ridgeRound:+$("ridgeRound").value,
    rampOn:$("rampOn").checked, rampSame:$("rampSame").checked, rampFront:+$("rampFront").value, rampRear:+$("rampRear").value,
    pocketsOn:$("pocketsOn").checked, pocketSkin:numOrNull("pocketSkin"), pocketRib:numOrNull("pocketRib"), pocketBorder:numOrNull("pocketBorder"), pocketCell:numOrNull("pocketCell"), pocketInfill:numOrNull("pocketInfill"),
    style:'tapered-rail', refMode:refMode
  }));
  // v0.38.0: a flat-sided underside starts with no pads; they come back only where a frame bolt is short of wall
  if(flatSidedOn(P)) P.intPadBoost=0;
  rimAutoNormalizeP(twoAngleNormalizeP(P)); // v0.50.0
  Link.prepSliderP(railPatternNormalizeP(P));
  if(flatSidedOn(P)&&P.frameMountStyle==="integrated"&&(!P._sk||!Link.st.matchHoles)){ padShortBolts(P); if(P._sk) P._sk=Link.context(P); }
  return P;
}
/* bolts at their own heights: just enough pad for every frame bolt's wall (the Link does the same for the skid's holes).
   A pad has no height at the thin edge, so where it doesn't help it is taken off again and the bolt's own warning stands. */
function padShortBolts(P){
  let last=Infinity;
  for(let it=0;it<8;it++){
    let below=0; for(const b of integratedBoltSpecs(P,P.sliderWidth)) below=Math.max(below,(b.want+b.r+1.0)-b.localH);
    if(below<=1e-6) return;
    if(below>last-1e-3){ P.intPadBoost=0; try{ delete P.__topPlane; }catch(e){} return; }
    last=below;
    P.intPadShape="long"; P.intPadBlend="merge"; P.intPadBoost+=below;
    try{ delete P.__topPlane; }catch(e){}
  }
}

/* ---- mounting-point list: freely editable X positions ---- */
let mountPositions=[48,99,150];
function renderMountList(){
  const wrap=$("mountList");
  wrap.innerHTML="";
  mountPositions.forEach((x,i)=>{
    const row=document.createElement("div"); row.className="mountRow";
    row.innerHTML=`<span class="idx">${i+1}</span><input type="number" step="1" value="${x}"><span class="u">mm</span><button type="button" class="mountDel">×</button>`;
    const inp=row.querySelector("input");
    inp.addEventListener("input",()=>{ mountPositions[i]=+inp.value; requestUpdate(); scheduleSaveHash(); }); // v0.28.0 (E3): debounced, as the other list editors
    row.querySelector(".mountDel").addEventListener("click",()=>{
      mountPositions.splice(i,1); renderMountList(); update(); scheduleSaveHash();
    });
    wrap.appendChild(row);
  });
}
$("addMount").addEventListener("click",()=>{
  const len=+$("sliderLength").value;
  const last=mountPositions.length?mountPositions[mountPositions.length-1]:len*0.25;
  mountPositions.push(Math.round(Math.min(len-10,last+Math.max(20,len*0.2))));
  renderMountList(); update(); scheduleSaveHash();
});
$("evenMounts").addEventListener("click",()=>{
  const len=+$("sliderLength").value;
  mountPositions=evenMountPositions(Math.max(mountPositions.length,3),len);
  renderMountList(); update(); scheduleSaveHash();
});

/* ---- frame-mount tab's own mounting-point list: freely editable, in mm
   from the TAB's own front edge (mountTabSpan's x0) -- fully decoupled
   from the body's mountPositions above (Goal 3 of
   tab-independent-through-bolt-counterbore-and-spacing-spec.md). Empty
   (the default) means "no override yet" -- tabMountPositionsFor() falls
   back to the legacy derived behavior (the body's own list, scoped to the
   tab's span) so every config saved before this feature shipped keeps
   identical tab hole positions until the user actually adds a point here. */
let tabMountPositions=[];
function renderTabMountList(){
  const wrap=$("tabMountList");
  wrap.innerHTML="";
  const gi=+$("mountTabHoleInset").value;
  tabMountPositions.forEach((m,i)=>{
    const e=mountEntry(m);
    const row=document.createElement("div"); row.className="mountRow";
    row.innerHTML=`<span class="idx">${i+1}</span>`+
      `<input type="number" step="1" class="pos" value="${e.x}"><span class="u">mm</span>`+
      `<span class="lbl">in</span><input type="number" step="0.5" min="0" class="ovr" value="${e.h==null?"":e.h}" placeholder="${gi.toFixed(1)}">`+
      `<span class="res" data-tab="${i}"></span>`+
      `<button type="button" class="mountDel">×</button>`;
    const pos=row.querySelector(".pos"), ovr=row.querySelector(".ovr");
    const commit=()=>{
      const h=(ovr.value==="")?null:+ovr.value;
      tabMountPositions[i]=(h==null)?(+pos.value):{x:+pos.value,h};
      requestUpdate(); scheduleSaveHash();
    };
    pos.addEventListener("input",commit);
    ovr.addEventListener("input",commit);
    row.querySelector(".mountDel").addEventListener("click",()=>{
      tabMountPositions.splice(i,1); renderTabMountList(); update(); scheduleSaveHash();
    });
    wrap.appendChild(row);
  });
}
$("addTabMount").addEventListener("click",()=>{
  const [tx0,tx1]=mountTabSpan(readP());
  const span=Math.max(1,tx1-tx0);
  const last=tabMountPositions.length?mountEntry(tabMountPositions[tabMountPositions.length-1]).x:span*0.25;
  tabMountPositions.push(Math.round(Math.min(span-4,last+Math.max(8,span*0.2))));
  renderTabMountList(); update(); scheduleSaveHash();
});
$("clearIntHeights").addEventListener("click",()=>{
  intMountPositions=intMountPositions.map(m=>mountEntry(m).x);
  renderIntMountList(); update(); scheduleSaveHash();
});
$("clearTabInsets").addEventListener("click",()=>{
  tabMountPositions=tabMountPositions.map(m=>mountEntry(m).x);
  renderTabMountList(); update(); scheduleSaveHash();
});
$("evenTabMounts").addEventListener("click",()=>{
  const [tx0,tx1]=mountTabSpan(readP());
  const span=Math.max(1,tx1-tx0);
  const keepT=tabMountPositions.map(m=>mountEntry(m).h);
  tabMountPositions=evenMountPositions(Math.max(tabMountPositions.length,2),span)
    .map((x,i)=>keepT[i]==null?x:{x,h:keepT[i]});
  renderTabMountList(); update(); scheduleSaveHash();
});

/* v0.39.0: every list of places along the slider, for the 3D view's handles: read as copies, written back whole */
function holes(){ const c=a=>JSON.parse(JSON.stringify(a)); return {body:c(mountPositions),tab:c(tabMountPositions),int:c(intMountPositions),lip:c(lipCutoutZones),cut:c(fitCuts)}; }
function setHoles(h){
  const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
  if(!same(h.body,mountPositions)){ mountPositions=h.body; renderMountList(); }
  if(!same(h.tab,tabMountPositions)){ tabMountPositions=h.tab; renderTabMountList(); }
  if(!same(h.int,intMountPositions)){ intMountPositions=h.int; renderIntMountList(); }
  if(!same(h.lip,lipCutoutZones)){ lipCutoutZones=h.lip; renderLipZoneList(); }
  if(!same(h.cut,fitCuts)){ fitCuts=h.cut; renderFitCutList(); }
  requestUpdate(); scheduleSaveHash();
}

/* ---- through-body frame bolt positions: absolute mm from
   the slider's front (x=0), independent of the body's mountPositions. */
let intMountPositions=[50,180];
function renderIntMountList(){
  const wrap=$("intMountList");
  wrap.innerHTML="";
  const gh=+$("intBoltHeight").value;
  intMountPositions.forEach((m,i)=>{
    const e=mountEntry(m);
    const row=document.createElement("div"); row.className="mountRow";
    row.innerHTML=`<span class="idx">${i+1}</span>`+
      `<input type="number" step="1" class="pos" value="${e.x}"><span class="u">mm</span>`+
      `<span class="lbl">h</span><input type="number" step="0.5" min="0" class="ovr" value="${e.h==null?"":e.h}" placeholder="${gh.toFixed(1)}">`+
      `<span class="res" data-i="${i}"></span>`+
      `<button type="button" class="mountDel">×</button>`;
    const pos=row.querySelector(".pos"), ovr=row.querySelector(".ovr");
    const commit=()=>{
      const h=(ovr.value==="")?null:+ovr.value;
      intMountPositions[i]=(h==null)?(+pos.value):{x:+pos.value,h};
      requestUpdate(); scheduleSaveHash();
    };
    pos.addEventListener("input",commit);
    ovr.addEventListener("input",commit);
    row.querySelector(".mountDel").addEventListener("click",()=>{
      intMountPositions.splice(i,1); renderIntMountList(); update(); scheduleSaveHash();
    });
    wrap.appendChild(row);
  });
}
/* "Copy to editable list": writes whatever the pattern currently resolves
   to into the ordinary list for the active mount style and switches the
   pattern off, so the user keeps the measured numbers as a starting point
   and gets the normal add/remove/retype controls back. The reverse (list ->
   pattern) isn't offered: a pattern is measured data, not something to
   back-fill from a hand-edited list. */
$("railPatternSink").addEventListener("click",()=>{
  const P=readP();
  const fit=railPatternSinkFit(P,P.sliderWidth,+$("thicknessInboard").max||40);
  if(!fit){ update(); return; }
  $("railPatternBodyRise").value=fit.bodyRise;
  $("thicknessInboard").value=Math.max(fit.thicknessInboard,+$("thicknessInboard").min||4);
  update(); scheduleSaveHash();
});
$("railPatternFitBody").addEventListener("click",()=>{
  const P=readP();
  const fit=railPatternBodyFit(P,P.sliderWidth,+$("thicknessInboard").max||40);
  if(!fit) { update(); return; }
  $("thicknessInboard").value=Math.max(fit.thicknessInboard,+$("thicknessInboard").min||4);
  $("thicknessFront").value=fit.thicknessFront;
  $("thicknessRear").value=fit.thicknessRear;
  update(); scheduleSaveHash();
});
$("railPatternUnlock").addEventListener("click",()=>{
  const P=readP(), pe=railPatternEntries(P);
  if(!pe.length) return;
  if(P.frameMountStyle==='integrated'){
    const specs=integratedBoltSpecs(P,P.sliderWidth);
    intMountPositions=specs.map(b=>({x:+b.mx.toFixed(2),h:+((b.hFace!=null?b.hFace:b.vc).toFixed(2))}));
    $("railPattern").value="";
    renderIntMountList();
  } else {
    const [x0,x1]=mountTabSpan(P);
    tabMountPositions=pe.filter(e=>e.x>=x0-1e-6&&e.x<=x1+1e-6)
                        .map(e=>({x:+(e.x-x0).toFixed(2),h:+e.inset.toFixed(2)}));
    $("railPattern").value="";
    if($("mountTabLengthMode").value==="pattern"){
      /* freeze the span the pattern had chosen, so the holes it just wrote
         stay where they are now that nothing is sizing the tab for them */
      $("mountTabLengthMode").value="custom";
      $("mountTabLength").value=Math.round(x1-x0);
      $("mountTabOffsetX").value=Math.round((x0+x1)/2-P.sliderLength/2);
    }
    renderTabMountList();
  }
  update(); scheduleSaveHash();
});
$("addIntMount").addEventListener("click",()=>{
  const len=+$("sliderLength").value;
  const last=intMountPositions.length?mountEntry(intMountPositions[intMountPositions.length-1]).x:len*0.25;
  intMountPositions.push(Math.round(Math.min(len-8,last+Math.max(20,len*0.2))));
  renderIntMountList(); update(); scheduleSaveHash();
});
$("evenIntMounts").addEventListener("click",()=>{
  const len=+$("sliderLength").value;
  const keepI=intMountPositions.map(m=>mountEntry(m).h);
  intMountPositions=evenMountPositions(Math.max(intMountPositions.length,2),len)
    .map((x,i)=>keepI[i]==null?x:{x,h:keepI[i]});
  renderIntMountList(); update(); scheduleSaveHash();
});

/* ---- body fitment edge cuts ---- */
// true when an inboard cut would run through a stretch of edge kept whole for the frame screws
function landsHoldCut(P){ const k=inboardLands(P,P.sliderWidth); return !!k&&fitCutsFor(P,P.sliderWidth).some(c=>c.edge==="inboard"&&c.type==="through"&&k.lands.some(l=>l[1]>c.s-1&&l[0]<c.e+1)); }
let fitCuts=[];
function renderFitCutList(){
  const wrap=$("fitCutList");
  wrap.innerHTML="";
  const opt=(v,l,cur)=>`<option value="${v}"${cur===v?' selected':''}>${l}</option>`;
  fitCuts.forEach((c,i)=>{
    const row=document.createElement("div"); row.className="fitCutRow";
    row.innerHTML=`<div class="line"><span class="idx">${i+1}</span>`+
      `<select class="fcEdge">${opt('inboard','Inboard',c.edge)}${opt('outboard','Outboard',c.edge)}</select>`+
      `<select class="fcShape">${opt('arc','Arc',c.shape)}${opt('notch','Notch',c.shape)}${opt('rampIn','Ramp in',c.shape)}${opt('rampOut','Ramp out',c.shape)}</select>`+
      `<select class="fcType">${opt('through','Through',c.type)}${opt('relief','Relief',c.type)}</select>`+
      `<button type="button" class="mountDel">×</button></div>`+
      `<div class="line"><span class="idx"></span>`+
      `<label class="mini">start<input type="number" class="fcStart" step="1" value="${c.start}"></label>`+
      `<label class="mini">end<input type="number" class="fcEnd" step="1" value="${c.end}"></label>`+
      `<label class="mini">depth<input type="number" class="fcDepth" step="0.5" min="0" value="${c.depth}"></label>`+
      `<label class="mini">radius<input type="number" class="fcRadius" step="0.5" min="0" value="${c.radius}"></label>`+
      `<label class="mini">relief<input type="number" class="fcRelief" step="0.5" min="0" value="${c.reliefDepth}"${c.type==='relief'?'':' disabled'}></label></div>`;
    const q=sel=>row.querySelector(sel);
    const onChange=()=>{
      c.edge=q(".fcEdge").value; c.shape=q(".fcShape").value; c.type=q(".fcType").value;
      c.start=+q(".fcStart").value; c.end=+q(".fcEnd").value; c.depth=+q(".fcDepth").value;
      c.radius=+q(".fcRadius").value; c.reliefDepth=+q(".fcRelief").value;
      q(".fcRelief").disabled=c.type!=='relief';
      requestUpdate(); scheduleSaveHash();
    };
    row.querySelectorAll("input").forEach(el=>el.addEventListener("input",onChange));
    row.querySelectorAll("select").forEach(el=>el.addEventListener("change",onChange));
    q(".mountDel").addEventListener("click",()=>{ fitCuts.splice(i,1); renderFitCutList(); update(); scheduleSaveHash(); });
    wrap.appendChild(row);
  });
}
$("addFitCut").addEventListener("click",()=>{
  const len=+$("sliderLength").value, w=+$("sliderWidth").value;
  const last=fitCuts.length?fitCuts[fitCuts.length-1].end:len*0.15;
  let start=Math.round(Math.min(len-30,last+10)), end=Math.min(len,start+40);
  // v0.52.0: Two-angle edge owns the outboard side, so a new cut starts on the inboard side, in the longest stretch between the frame screws and other cuts
  const two=$("twoAngleOn").checked;
  if(two){
    const P=Object.assign({},(lastBuilt&&lastBuilt.P)||readP()); P.fitCuts=[{edge:"inboard",shape:"notch",type:"through",start:0,end:len,depth:2,radius:0,reliefDepth:3}]; P._twoAngle=P._twoAngle||{};
    const busy=(inboardLands(P,w)||{lands:[]}).lands.concat(fitCuts.filter(c=>c.edge==="inboard").map(c=>[c.start,c.end])).sort((p,q)=>p[0]-q[0]);
    let at=0,a=0,b=0; for(const [x0,x1] of [...busy,[len,len]]){ if(x0-at>b-a){ a=at; b=x0; } at=Math.max(at,x1); }
    if(b-a>=8){ const n=Math.min(40,b-a); start=Math.round((a+b-n)/2); end=Math.floor((a+b+n)/2); }
  }
  fitCuts.push({edge:two?"inboard":"outboard",shape:"arc",type:"through",start,end,depth:+(two?Math.min(w*0.2,(end-start)*0.3):w*0.3).toFixed(1),radius:4,reliefDepth:3});
  renderFitCutList(); update(); scheduleSaveHash();
});

/* ---- Enhancement 2's lip cutout-zone list: freely editable {start,end,
   mode,height} zones, in mm from the slider's front (x=0) -- same
   editable-list convention as mountPositions/tabMountPositions above. */
let lipCutoutZones=[];
function renderLipZoneList(){
  const wrap=$("lipZoneList");
  wrap.innerHTML="";
  lipCutoutZones.forEach((z,i)=>{
    const row=document.createElement("div"); row.className="lipZoneRow";
    row.innerHTML=`<span class="idx">${i+1}</span>`+
      `<input type="number" class="lzStart" step="1" value="${z.start}" title="Start (mm)">`+
      `<input type="number" class="lzEnd" step="1" value="${z.end}" title="End (mm)">`+
      `<select class="lzMode"><option value="remove"${z.mode==='remove'?' selected':''}>Remove</option>`+
      `<option value="lower"${z.mode==='lower'?' selected':''}>Lower</option></select>`+
      `<input type="number" class="lzHeight" step="0.5" min="0" value="${z.height}" title="Lowered height (mm, only used when mode=Lower)">`+
      `<button type="button" class="mountDel">×</button>`;
    const onChange=()=>{
      z.start=+row.querySelector(".lzStart").value;
      z.end=+row.querySelector(".lzEnd").value;
      z.mode=row.querySelector(".lzMode").value;
      z.height=+row.querySelector(".lzHeight").value;
      requestUpdate(); scheduleSaveHash(); // v0.28.0 (E3)
    };
    row.querySelector(".lzStart").addEventListener("input",onChange);
    row.querySelector(".lzEnd").addEventListener("input",onChange);
    row.querySelector(".lzMode").addEventListener("change",onChange);
    row.querySelector(".lzHeight").addEventListener("input",onChange);
    row.querySelector(".mountDel").addEventListener("click",()=>{
      lipCutoutZones.splice(i,1); renderLipZoneList(); update(); scheduleSaveHash();
    });
    wrap.appendChild(row);
  });
}
$("addLipZone").addEventListener("click",()=>{
  const len=+$("sliderLength").value;
  const h=+$("lipHeight").value||5;
  const last=lipCutoutZones.length?lipCutoutZones[lipCutoutZones.length-1].end:len*0.4;
  const start=Math.round(Math.min(len-20,last+Math.max(10,len*0.1)));
  lipCutoutZones.push({start,end:Math.min(len,start+20),mode:"remove",height:+(h*0.5).toFixed(1)});
  renderLipZoneList(); update(); scheduleSaveHash();
});

/* Switching how the lip's top edge is entered keeps the shape you already
   have: angle -> heights seeds the two end heights from the current line;
   heights -> angle seeds a centre-pivot angle and the mid-length height. */
var lipModePrev=$("lipAngleMode").value;
$("lipAngleMode").addEventListener("change",()=>{
  const now=$("lipAngleMode").value;
  if(now===lipModePrev) return;
  const P=Object.assign(readP(),{lipAngleMode:lipModePrev});
  const ln=lipLine(P,P.sliderLength);
  const r05=v=>Math.round(v*2)/2;
  if(now==="heights"){
    $("lipHeightFront").value=clamp(r05(ln.front),1,LIP_H_MAX);
    $("lipHeightRear").value=clamp(r05(ln.rear),1,LIP_H_MAX);
  } else {
    const a=clamp(Math.round(ln.angle*4)/4,-LIP_ANGLE_MAX,LIP_ANGLE_MAX);
    $("lipAngle").value=a; $("lipPivot").value="center";
    $("lipHeight").value=clamp(r05(ln.at(P.sliderLength/2)),1,20);
  }
  lipModePrev=now;
});
let refMode="chassis";
function setRefMode(m){
  refMode=m;
  $("refChassisBtn").classList.toggle("active",m==="chassis");
  $("refBodyBtn").classList.toggle("active",m==="body");
}
$("refChassisBtn").addEventListener("click",()=>{setRefMode("chassis"); update(); scheduleSaveHash();});
$("refBodyBtn").addEventListener("click",()=>{setRefMode("body"); update(); scheduleSaveHash();});

function initSelects(){
  const vp=$("vehiclePreset");
  VEHICLE_PRESETS.forEach((v,i)=>vp.appendChild(new Option(v.label,i)));
  vp.addEventListener("change",()=>{
    const v=VEHICLE_PRESETS[+vp.value]; if(!v||!v.set) return;
    for(const k in v.set) if($(k)) $(k).value=v.set[k];
    mountPositions=evenMountPositions(Math.max(mountPositions.length,3),+$("sliderLength").value);
    renderMountList();
    update(); refreshQuickBuildLabels();
  });

  const qb=$("quickBuild");
  qb.appendChild(new Option("Pick a quick build…",""));
  QUICK_BUILDS.forEach((b,i)=>qb.appendChild(new Option(b.name,i)));
  qb.addEventListener("change",()=>{
    if(qb.value==="") return;
    const b=QUICK_BUILDS[+qb.value];
    // v0.3.0 controls go back to "off" first, so a build only turns on what it names
    for(const k in V3_DEFAULTS){ const el=$(k); if(!el) continue; if(el.type==="checkbox") el.checked=!!V3_DEFAULTS[k]; else el.value=V3_DEFAULTS[k]; }
    removedPresetNote=false;
    for(const k in b.set){
      const el=$(k); if(!el) continue;
      if(el.type==="checkbox") el.checked=b.set[k]; else el.value=b.set[k];
    }
    if(b.intMounts) { intMountPositions=b.intMounts.slice(); renderIntMountList(); }
    /* railCenter: park the pattern's own origin so the group sits centred on
       the current slider. It's a one-time starting position, not a live
       binding -- the anchor stays put afterwards however the slider grows,
       which is the whole point of a fixed pattern. */
    if(b.railCenter){
      const pat=railPatternById($("railPattern").value);
      if(pat){
        const span=Math.max.apply(null,pat.holes.map(h=>h.x));
        $("railPatternAnchorX").value=Math.max(0,Math.round(((+$("sliderLength").value)-span)/2*2)/2);
      }
    }
    if(b.mountPositions) mountPositions=b.mountPositions.slice();
    else if(b.mounts!=null) mountPositions=evenMountPositions(b.mounts,+$("sliderLength").value);
    renderMountList();
    if(b.frameMount) $("frameMountStyle").value=(b.frameMount==="auto")?(Link.linked()?"skid":"tab"):b.frameMount;
    if(b.tabMountPositions){ tabMountPositions=b.tabMountPositions.slice(); renderTabMountList(); }
    if(b.fitCuts){ fitCuts=b.fitCuts.map(c=>Object.assign({},c)); renderFitCutList(); }
    // v0.50.0: the width that makes the pair this wide on the frame in use (a standoff tab sits half in the plate's edge)
    if(b.across) $("sliderWidth").value=clamp(Math.round(b.across-readP().chassisWidth-b.set.mountTabThickness)/2,20,b.set.sliderWidth+20);
    // v0.3.5: a quick build with a skid in the set starts flush with the skid
    if(Link.linked()){ Link.st.bottomZ="auto"; Link.st.bodyTopZ=null; Object.assign(Link.st,b.link); applyLinkState(Link.st);
      // v0.53.0: a build with its own Slider height, unless that puts the plate in front of the skid's screw heads
      if(b.bottomZ!=null) setHeightClear(b.bottomZ); }
    update();
  });

  // v0.63.0: the same list as picture cards. The lit one is the build the shape still matches (sizes that follow the truck aside)
  const SIZES=new Set(["sliderLength","sliderWidth","frameMountStyle"]), PICS=["curved","flat","tapered","through","flatPlate","wagon","twoAngle"];
  StyleCards.mount($("quickCards"),QUICK_BUILDS.map((b,i)=>({key:PICS[i],name:b.name,desc:b.desc,pic:StyleCards.sliderPics[PICS[i]],
    on:()=>Object.entries(b.set).every(([k,v])=>{ const el=$(k); return SIZES.has(k)||!el||(el.type==="checkbox"?el.checked===v:typeof v==="number"?Math.abs(parseFloat(el.value)-v)<1e-6:el.value===String(v)); }),
    apply:()=>{ qb.value=String(i); qb.dispatchEvent(new Event("change",{bubbles:true})); }})),{label:"Quick build",select:qb});

  /* v0.53.0: a Slider height; when the body would cover a skid screw's head there, the nearer of just above the heads and Auto */
  function setHeightClear(z){
    const put=v=>{ Link.st.bottomZ=v; applyLinkState(Link.st); const P=readP(), SK=P._sk;
      const hit=SK&&SK.skidMode&&SK.lays?Object.values(SK.lays).map(l=>l&&l.holes&&Link.headsBlocked(P,SK,l)).filter(Boolean):[];
      return { up:hit.length?Math.max(...hit.map(h=>h.clearUp||0)):null, want:((SK&&SK.plc.height)||{}).want||0 }; };
    const r=put(z); if(r.up===null) return;
    // with a pitch one end's screw needs more than the other's, so go up in 0.5 mm steps
    const auto=put("auto").want;
    for(let up=Math.max(z,Math.ceil(r.up*10)/10);up-z<=Math.abs(auto-z);up+=0.5) if(put(+up.toFixed(2)).up===null) return;
    put("auto");
  }

  /* v0.52.0: a new underside and frame mount only; everything on top stays */
  const bs=$("bottomSwap");
  bs.appendChild(new Option("Pick a bottom…",""));
  BOTTOMS.forEach((b,i)=>bs.appendChild(new Option(b.name,i)));
  bs.addEventListener("change",()=>{
    if(bs.value==="") return;
    const b=BOTTOMS[+bs.value], P=(lastBuilt&&lastBuilt.P)||readP(), was=$("frameMountStyle").value;
    const to=b.frameMount==="auto"?(Link.linked()?"skid":"tab"):b.frameMount, half=(+$("mountTabThickness").value||0)/2;
    // the frame screws stay where they are along the slider
    if(to==="integrated"&&was!=="integrated"&&P.mountTabEnabled){ const sk=was==="skid"&&P._sk&&P._sk.skidMode, xs=sk?P._sk.lays.R.holes.filter(h=>h.onFace).map(h=>h.x):tabMountPositionsFor(P,P.mountPositions||[],...mountTabSpan(P)); if(xs.length){ intMountPositions=xs.map(x=>+x.toFixed(2)); renderIntMountList(); } }
    if(to==="tab"&&was==="integrated"){ const xs=integratedMountPositions(P); if(xs.length){ $("mountTabLengthMode").value="full"; tabMountPositions=xs.map(x=>+x.toFixed(2)); renderTabMountList(); } }
    // a standoff tab holds the plate half its thickness off the frame: keep the outboard edge, and the lip on it, in the same place
    const shift=((was==="tab"&&P.mountTabEnabled)-(to==="tab"))*half, move=id=>{ $(id).value=+(+$(id).value+shift).toFixed(2); };
    if(shift){ move("sliderWidth"); if(!P.endTabAuto) move("endTabOffsetU"); }
    for(const k in b.set){ const el=$(k); if(!el) continue; if(el.type==="checkbox") el.checked=b.set[k]; else el.value=b.set[k]; }
    $("frameMountStyle").value=to;
    // v0.53.0: on a skid the flat face, and the body on it, stay at the same height where they can (levelZ: before the pitch moves it)
    const plc=P._sk&&P._sk.plc; let moved="";
    if(plc&&plc.height&&Link.linked()){
      const at=()=>((readP()._sk||{}).plc||{}), t=$("thicknessInboard"), z0=plc.levelZ;
      Link.st.bottomZ="auto"; Link.st.topZ=null; applyLinkState(Link.st);
      if(to==="integrated"){
        // the frame side takes up the difference in its own 0.5 mm steps, the Slider height the rest; a step that doesn't help is undone
        const start=t.value; let d=at().levelZ-z0;
        t.value=clamp(Math.floor((+t.value-d)*2+1e-6)/2,Math.max(8,+t.min),+t.max);
        let h=at().height; d=at().levelZ-z0;
        if(h&&d<-0.02&&d>-0.52){ Link.st.bottomZ=+(h.want-d).toFixed(2); applyLinkState(Link.st); h=at().height; d=at().levelZ-z0; }
        if(!h||h.limited||h.want<-0.05||d<-0.52){ t.value=start; Link.st.bottomZ="auto"; applyLinkState(Link.st); }
      }else{ const h=at().height; if(h) setHeightClear(+(z0-h.depth-h.zLow).toFixed(2)); }
      const q=at(), e=(q.levelZ||0)-z0; if(Math.abs(e)>0.1) moved=` The flat face, and the body on it, now sits ${Math.abs(e).toFixed(1)} mm ${e>0?"higher":"lower"}.`;
    }
    bs.dataset.moved=moved;
    bs.dataset.last=b.name; bs.value="";
    update(); scheduleSaveHash();
  });

  const rp=$("railPattern");
  rp.appendChild(new Option("None (edit holes by hand)",""));
  RAIL_PATTERNS.forEach(pat=>rp.appendChild(new Option(pat.name,pat.id)));
  // no shipped patterns: the whole section stays out of the way until one is added to RAIL_PATTERNS
  if(!RAIL_PATTERNS.length){ const sec=$("secRailPattern"); if(sec) sec.style.display="none"; }
  const rs=$("railPatternSet");
  RAIL_PATTERN_SETS.forEach(o=>rs.appendChild(new Option(o.label,o.id)));
  rp.addEventListener("change",()=>{
    const pat=railPatternById(rp.value);
    /* Selecting a pattern seeds the numbers it was measured with -- bolt
       diameter, head/counterbore, and the margin it was drawn for -- so the
       holes it produces match the hardware without a second trip through
       the manual. The user can still change any of them afterwards. */
    if(pat){
      $("railPatternMargin").value=pat.topMargin;
      $("mountHoleDia").value=pat.boltDia;
      $("intBoltDia").value=pat.boltDia;
      $("tabCounterboreDiameter").value=pat.headDia;
      $("tabCounterboreDepth").value=pat.cboreDepth;
    }
    update(); scheduleSaveHash();
  });

}
function refreshQuickBuildLabels(){ /* reserved for future mass-annotated labels */ }

/* ============================================================
   VIEWPORT -- combined app: one shared renderer owned by the shell
   (src/shell/viewport.js). update() hands the local builds over through
   Shell.onSliderUpdate; the shell places them in the truck frame.
   ============================================================ */
let planView=false;
function refreshPlanLabel(){ $("planlabel").textContent = planView ? "Plan view (flat face) ⇄" : "Cross-section ⇄"; }
$("planlabel").addEventListener("click",()=>{ planView=!planView; refreshPlanLabel(); // v0.28.0 (E4): only the 2D drawing changes, so redraw it instead of rebuilding the slider
  if(lastBuilt && !updTimer && $("note").className!=="bad") drawCrossSection(lastBuilt.P,lastBuilt.built.cs,lastBuilt.built.mounts,lastBuilt.built.bossR,lastBuilt.built.holeR); else update(); scheduleSaveHash(); });
/* plan view: the outline seen looking at the flat face, length running
   down the canvas, width exaggerated so edge cuts are readable */
function drawPlanView(P,cs,mounts,holeR){
  const c=$("planc"), g=c.getContext("2d"), S=c.width;
  g.clearRect(0,0,S,S);
  const L=P.sliderLength, W=cs.uMax, pad=18;
  const ky=(S-2*pad)/L;
  const ex=Math.max(1,Math.min(8,Math.floor(((S-2*pad)*0.55)/(W*ky))));
  const kx=ky*ex, ox=(S-W*kx)/2;
  const X=u=>ox+u*kx, Y=x=>pad+x*ky;
  const n=Math.min(600,Math.max(60,Math.round(L*2)));
  const xs=[]; for(let i=0;i<=n;i++) xs.push(L*i/n);
  const fp=xs.map(x=>bodyFootprintAt(P,x,W));
  g.fillStyle="rgba(53,167,224,0.12)"; g.strokeStyle="#35A7E0"; g.lineWidth=1.4;
  g.beginPath();
  xs.forEach((x,i)=> i? g.lineTo(X(fp[i][0]),Y(x)) : g.moveTo(X(fp[i][0]),Y(x)));
  for(let i=n;i>=0;i--) g.lineTo(X(fp[i][1]),Y(xs[i]));
  g.closePath(); g.fill(); g.stroke();
  // nominal edges
  g.strokeStyle="#22323C"; g.setLineDash([2,3]);
  g.strokeRect(X(0),Y(0),W*kx,L*ky); g.setLineDash([]);
  // relief pockets
  g.strokeStyle="#E9A13B"; g.setLineDash([3,2]);
  for(const cut of fitCutsFor(P,W)){
    if(cut.type!=='relief') continue;
    const inb=cut.edge==='inboard';
    g.beginPath();
    const m=60, x0=cut.s, x1=cut.e;
    for(let i=0;i<=m;i++){ const x=x0+(x1-x0)*i/m; let d;
      if(cut.shape==='notch') d=cut.depth; else if(cut.shape==='rampIn') d=cut.depth*(x-cut.s)/(cut.e-cut.s); else if(cut.shape==='rampOut') d=cut.depth*(cut.e-x)/(cut.e-cut.s); else d=fitCutDepthAt(cut,x);
      const u=inb?d:W-d; if(i===0){ g.moveTo(X(inb?0:W),Y(x)); } g.lineTo(X(u),Y(x)); }
    g.lineTo(X(inb?0:W),Y(x1)); g.stroke();
  }
  g.setLineDash([]);
  // frame bolts (seen from the flat face: a line across from the frame edge)
  g.strokeStyle="#E9A13B";
  for(const b of integratedBoltSpecs(P,W)){
    g.beginPath(); g.moveTo(X(b.uFrame),Y(b.mx)); g.lineTo(X(b.frameOutboard?0:W),Y(b.mx)); g.stroke();
    g.beginPath(); g.arc(X(b.uFrame),Y(b.mx),3,0,TAU); g.stroke();
  }
  // strap slots
  g.strokeStyle="#DEE9EF";
  { const otherSide=P.strapSlotsEnabled&&P.strapSlotSide==="L"; // v0.25.0 (D4): this view is the right slider; slots on the left only show dashed
    if(otherSide) g.setLineDash([3,3]);
    const ss=strapSlotSpecs(P,W);
    for(const sl of ss) g.strokeRect(X(sl.cu-sl.wid/2),Y(sl.cx-sl.len/2),sl.wid*kx,sl.len*ky);
    g.setLineDash([]);
    if(otherSide&&ss.length){ g.fillStyle="#7A929E"; g.font="10px monospace"; const s0=ss[0]; g.fillText("slots: left slider only",X(W)+4,Y(s0.cx)+3); } }
  // body holes
  if(P.bodyMountHolesEnabled){ const cu=clamp(P.holeOffset,holeR+1.5,W-holeR-1.5);
    for(const mx of mounts){ g.beginPath(); g.ellipse(X(cu),Y(mx),Math.max(1.5,holeR*kx),Math.max(1.5,holeR*ky),0,0,TAU); g.stroke(); } }
  g.fillStyle="#7A929E"; g.font="10px monospace";
  g.fillText("front",X(W)+4,Y(0)+8);
  g.fillText("inboard",4,Y(0)+8);
  g.fillText(`width ×${ex}`,4,S-6);
}
/* Frame elevation: the pattern seen from outboard, the way it sits on the
   truck -- X along the chassis, Y up from the rail's lower edge. Neither
   existing 2D view shows this plane (cross-section is width x height at one
   station, plan view is length x width), and an anchor or mirror mistake is
   invisible in both while being obvious here. */
function drawRailPatternView(P){
  const c=$("railPatternView"); if(!c) return;
  const dpr=Math.min(devicePixelRatio||1,2);
  const cw=Math.max(200,c.clientWidth||320), ch=150;
  if(c.width!==Math.round(cw*dpr)||c.height!==Math.round(ch*dpr)){ c.width=Math.round(cw*dpr); c.height=Math.round(ch*dpr); }
  const g=c.getContext("2d");
  g.setTransform(dpr,0,0,dpr,0,0);
  g.clearRect(0,0,cw,ch);
  const css=getComputedStyle(document.body);
  const ink=css.color||"#222";
  const pe=railPatternEntries(P);
  g.font="10px system-ui,sans-serif"; g.textBaseline="middle";
  if(!pe.length){
    g.globalAlpha=.55; g.fillStyle=ink;
    g.fillText("No pattern selected, hole positions come from the lists above.",10,ch/2);
    g.globalAlpha=1; return;
  }
  const tabOn=P.frameMountStyle!=='integrated';
  const topRef=pe[0].topRef, r=(P.railPatternBoltR||((railPatternOf(P)||{}).boltDia||3.5)/2);
  const [sx0,sx1]=tabOn?mountTabSpan(P):[0,P.sliderLength];
  const xs=pe.map(e=>e.x);
  const xLo=Math.min(sx0,Math.min.apply(null,xs)-10), xHi=Math.max(sx1,Math.max.apply(null,xs)+10);
  const padL=8,padR=8,padT=10,padB=16;
  const k=Math.min((cw-padL-padR)/Math.max(1,xHi-xLo),(ch-padT-padB)/Math.max(1,topRef+6));
  const X=x=>padL+(x-xLo)*k, Y=y=>ch-padB-y*k;
  // the body/tab material the holes live in
  g.fillStyle="rgba(46,155,214,0.14)"; g.strokeStyle="rgba(46,155,214,0.85)"; g.lineWidth=1;
  g.beginPath();
  g.rect(X(sx0),Y(topRef),(sx1-sx0)*k,topRef*k);
  g.fill(); g.stroke();
  // rail datum
  g.strokeStyle="rgba(40,160,70,0.95)"; g.setLineDash([5,4]); g.beginPath();
  g.moveTo(0,Y(0)); g.lineTo(cw,Y(0)); g.stroke(); g.setLineDash([]);
  g.fillStyle="rgba(40,160,70,0.95)"; g.fillText("rail lower edge",padL,Y(0)+8);
  // the body's top face: everything under this line is bored through the body
  const rise=tabOn?Math.max(0,+P.railPatternBodyRise||0):0;
  if(rise>0.01&&rise<topRef){
    g.strokeStyle="rgba(214,120,46,0.95)"; g.setLineDash([2,3]); g.beginPath();
    g.moveTo(0,Y(rise)); g.lineTo(cw,Y(rise)); g.stroke(); g.setLineDash([]);
    g.fillStyle="rgba(214,120,46,0.95)";
    const lbl="body top face"; g.fillText(lbl,cw-8-g.measureText(lbl).width,Y(rise)-7);
  }
  const COL={frontUpper:"#d04a2a",frontLower:"#2a7ad0",rearLower:"#2a7ad0",rearUpper:"#d08a2a"};
  // a vertical stack shares one x, so alternate the label side rather than
  // printing every id on top of the one above it
  const seen={};
  for(const e of pe){
    const key=e.x.toFixed(1); const nth=(seen[key]=(seen[key]||0)+1);
    const rr=Math.max(2,r*k);
    g.strokeStyle=COL[e.role]||ink; g.lineWidth=1.4;
    g.beginPath(); g.arc(X(e.x),Y(e.y),rr,0,TAU);
    if(e.inRail) g.setLineDash([3,2]);
    g.stroke(); g.setLineDash([]);
    g.globalAlpha=.85; g.fillStyle=g.strokeStyle;
    const w=g.measureText(e.id).width;
    g.fillText(e.id, (nth%2)?X(e.x)+rr+2:X(e.x)-rr-2-w, Y(e.y));
    g.globalAlpha=1;
  }
  g.globalAlpha=.6; g.fillStyle=ink;
  g.fillText((tabOn?"tab":"body")+" "+topRef.toFixed(1)+"mm above the rail datum",padL,padT);
  g.globalAlpha=1;
}
/* What the active pattern resolved to, and anything about the current body
   that stops a hole landing where it's supposed to. Pattern holes are never
   moved to make them fit, so every problem here is reported rather than
   silently absorbed -- that is the difference between a pattern and the
   ordinary hole lists. */
function railPatternReport(P){
  const pe=railPatternEntries(P);
  if(!pe.length) return {entries:[],issues:[],html:"—",n:0};
  const tabOn=P.frameMountStyle!=='integrated';
  const issues=[], rows=[];
  const need=railPatternMinLength(P);
  const shortSlider=P.sliderLength<need-1e-6;
  if(shortSlider) issues.push(`the slider is ${P.sliderLength.toFixed(0)}mm but this pattern spans ${need.toFixed(1)}mm of it, lengthen the slider or pick a smaller hole set`);
  // only worth saying when the TYPED position was the one overridden --
  // under an align policy the position is meant to be computed
  const anchorMoved=(P.railPatternAlign||'fixed')==='fixed'
    && Math.abs(railPatternAnchorEff(P)-(+P.railPatternAnchorX||0))>0.01;
  /* A recess wider than the closest hole spacing makes two pockets grow into
     each other. On this kind of pattern that's a real prospect -- link mounts
     stack holes a bolt-diameter apart -- and the merged pair cuts a sliver
     the boolean can't close, so it's worth naming before the mesh warning
     does it in less useful words. Exactly tangent is fine and is what the
     reference bracket itself does. */
  let closest=null;
  for(let i=0;i<pe.length;i++) for(let j=i+1;j<pe.length;j++){
    const d=Math.hypot(pe[i].x-pe[j].x, pe[i].y-pe[j].y);
    if(!closest||d<closest.d) closest={d,a:pe[i].id,b:pe[j].id};
  }
  const recess=tabOn
    ? (P.tabCounterboreEnabled?Math.max(+P.tabCounterboreDiameter||0,+P.mountHoleDia||0):(+P.mountHoleDia||0))
    : ((P.intBoreStyle!=='plain')?Math.max(+P.intHeadDia||0,+P.intBoltDia||0):(+P.intBoltDia||0));
  // 0.05mm of slack: the pattern's own stacks are a hair under a round 6.00
  // apart, and an exactly-tangent pair cuts cleanly -- only a real overlap
  // is worth a warning
  if(closest && recess>closest.d+0.05)
    issues.push(`the Ø${recess.toFixed(1)}mm ${tabOn?"counterbores":"head pockets"} at ${closest.a} and ${closest.b} overlap, those holes are ${closest.d.toFixed(2)}mm apart, so ${closest.d.toFixed(1)}mm is the widest that fits`);
  const routed={}; for(const b of railPatternBodySpecs(P,P.sliderWidth)) routed[b.patId]=true;
  for(const h of railPatternHoleFit(P,P.sliderWidth)){
    if(!h.blocked) continue;
    issues.push(`${h.id} (${RAIL_ROLE_LABEL[h.role]||h.role}) sits level with the body's own material but can't be bored through it, a screw can't reach it. Use Sink skid screws into body, or move Body rise off that hole`);
  }
  if(tabOn){
    const sp=mountTabSpan(P), reach=Math.max(1,P.mountTabWidth);
    const holeR=(P.insertMode?P.insertHoleDia:P.mountHoleDia)/2;
    const overlap=Math.max(2,Math.max(0.6,P.mountTabThickness)*0.5);
    for(const e of pe){
      const inSpan=e.x-holeR>=sp[0]-1e-6&&e.x+holeR<=sp[1]+1e-6;
      const topWall=e.inset-holeR;                 // material left above the hole
      const inBand=e.inset+holeR<=reach+overlap+1e-6;
      if(!inSpan) issues.push(`${e.id} (${RAIL_ROLE_LABEL[e.role]||e.role}) falls outside the tab at x=${e.x.toFixed(1)}mm`);
      else if(topWall<0.4) issues.push(`${e.id} leaves only ${Math.max(0,topWall).toFixed(1)}mm of tab above it, raise Material above top hole`);
      else if(!inBand) issues.push(`${e.id} hangs off the bottom of the tab band`);
      rows.push({id:e.id,role:e.role,x:e.x,v:e.inset,ok:inSpan&&topWall>=0.4&&inBand,inRail:e.inRail,unit:"in",body:!!routed[e.id]});
    }
  } else {
    const specs=integratedBoltSpecs(P,P.sliderWidth);
    const byId={}; specs.forEach(b=>{ byId[b.patId]=b; });
    let fitHint;   // computed at most once, and only when something misses
    for(const e of pe){
      const b=byId[e.id];
      if(!b) issues.push(`${e.id} (${RAIL_ROLE_LABEL[e.role]||e.role}) falls off the end of the slider at x=${e.x.toFixed(1)}mm`);
      else if(!b.fitsWall){
        if(fitHint===undefined) fitHint=railPatternBodyFit(P,P.sliderWidth,+$("thicknessInboard").max||40);
        issues.push(`${e.id} needs ${(e.inset+(+P.intBoltDia||3.2)/2+0.8).toFixed(1)}mm of frame-side material below the body's top face, but there is only ${b.localH.toFixed(1)}mm there`+
          (fitHint?`, Inboard thickness ${fitHint.thicknessInboard.toFixed(1)}mm${fitHint.tipsRaised?` with the tips raised to ${fitHint.thicknessFront.toFixed(1)}/${fitHint.thicknessRear.toFixed(1)}mm`:""} holds the whole set (Fit body to pattern)`
                   :`, no through-body shape reaches this hole set; it needs the standoff tab`));
      }
      rows.push({id:e.id,role:e.role,x:e.x,v:b?b.vc:e.inset,ok:!!(b&&b.fitsWall),inRail:e.inRail,unit:b?"v":"in"});
    }
  }
  const esc=t=>String(t).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); // v0.28.0 (R5): quotes too, as every other esc in the page
  const head=`<b>${rows.length}</b> hole${rows.length===1?"":"s"}, ${tabOn?"tab free edge":"body top face"} ${pe[0].topRef.toFixed(2)}mm above the rail datum`+
    (anchorMoved?` · held at x ${railPatternAnchorEff(P).toFixed(1)} to stay on the slider`:"")+
    (Object.keys(routed).length?` · ▪ = through the body (${Object.keys(routed).length})`:"");
  const list=rows.map(r=>`<span title="${esc(RAIL_ROLE_LABEL[r.role]||r.role)}${r.inRail?" · rail-only hole":""}${r.body?" · bored through the body":""}" style="display:inline-block;margin:0 8px 2px 0${r.ok?"":";color:#d04a2a;font-weight:600"}">`+
      `${esc(r.id)}${r.body?"▪":""} x${r.x.toFixed(1)} ${r.unit==="in"?"in":"v"}${r.v.toFixed(2)}</span>`).join("");
  return {entries:pe,issues,n:rows.length,
          html:head+'<div style="margin-top:4px;line-height:1.7">'+list+"</div>"+
               (issues.length?'<div style="margin-top:4px;color:#d04a2a">'+esc(issues[0])+(issues.length>1?` (+${issues.length-1} more)`:"")+"</div>":"")};
}
function drawCrossSection(P,cs,mounts,bossR,holeR){
  if(planView){ drawPlanView(P,cs,mounts,holeR); return; }
  const c=$("planc"), x=c.getContext("2d"), S=c.width;
  x.clearRect(0,0,S,S);
  const maxU=P.sliderWidth+P.bossOD/2+4;
  const maxV=Math.max(...cs.profiles.map(p=>p.topV))+P.groundClearanceGap+bossR+4;
  const pad=16, k=Math.min((S-2*pad)/maxU,(S-2*pad)/maxV);
  const X=u=>pad+u*k, Y=v=>S-pad-v*k;
  // ground / fit-line reference
  x.strokeStyle="#22323C"; x.lineWidth=1;
  x.beginPath(); x.moveTo(X(0),Y(0)); x.lineTo(X(maxU),Y(0)); x.stroke();
  x.beginPath(); x.moveTo(X(0),Y(0)); x.lineTo(X(0),Y(maxV)); x.stroke();
  // profile(s)
  x.strokeStyle="#35A7E0"; x.lineWidth=1.4;
  // through-bolt now works on every style, not just Flat -- see
  // throughHoleCut/clipPolygonHalf. Only draw the body's own mount-hole
  // schematic (boss box / bore circle) when Body mount holes is on --
  // matches the "no boss/pad geometry to draw" toggle behavior.
  const wantThrough=(P.mountStyle==="through" && P.bodyMountHolesEnabled);
  for(const prof of cs.profiles){
    x.beginPath();
    prof.poly.forEach((p,i)=> i? x.lineTo(X(p[0]),Y(p[1])) : x.moveTo(X(p[0]),Y(p[1])) );
    x.closePath(); x.stroke();
    if(P.bodyMountHolesEnabled){
      // mount schematic at a representative mount (drawn once)
      const cu=(prof.cu!=null)?prof.cu:Math.max(cs.plateT, prof.poly.reduce((b,p)=>p[1]>b[1]?p:b, prof.poly[0])[0]);
      x.strokeStyle="#E9A13B";
      if(P.mountAxis==="u"){
        // horizontal mount: the boss/hole bores in sideways past the outboard
        // edge instead of standing up from the top surface.
        const bb2={u1:prof.poly.reduce((m,p)=>Math.max(m,p[0]),-Infinity)};
        const cv=(prof.cv!=null)?prof.cv:prof.topV/2;
        const u0=bb2.u1-2, u1=bb2.u1+P.groundClearanceGap;
        x.strokeRect(X(u0),Y(cv+bossR),(u1-u0)*k,bossR*2*k);
        x.beginPath(); x.arc(X(u1),Y(cv),Math.max(2,holeR*k),0,TAU); x.stroke();
      } else if(wantThrough){
        // flush through-bolt: a real bore straight down through the material,
        // flat with the surface -- no raised boss to draw.
        x.beginPath(); x.arc(X(cu),Y(prof.topV),Math.max(2,holeR*k),0,TAU); x.stroke();
      } else {
        const z0=prof.topV, z1=prof.topV+P.groundClearanceGap;
        x.strokeRect(X(cu-bossR),Y(z1),bossR*2*k,(z1-z0)*k);
        x.beginPath(); x.arc(X(cu),Y(z1),Math.max(2,holeR*k),0,TAU); x.stroke();
      }
      x.strokeStyle="#35A7E0";
    }
  }
  // through-body frame bolt (seen end-on along x it's a band along u:
  // pilot bore from the frame face, then the wider head pocket) and
  // battery strap slots (vertical bands straight through)
  const bSpecs=integratedBoltSpecs(P,cs.uMax);
  if(bSpecs.length){
    const b=bSpecs[0], dir=b.frameOutboard?-1:1, seatU=b.uFrame+dir*b.seat, farU=b.frameOutboard?0:cs.uMax;
    x.strokeStyle="#E9A13B"; x.setLineDash([]);
    const band=(u0,u1,vc,r)=>{ const a=Math.min(u0,u1), c=Math.max(u0,u1); x.strokeRect(X(a),Y(vc+r),(c-a)*k,2*r*k); };
    if(b.hasHead){ band(b.uFrame,seatU,b.vc,b.r); band(seatU,farU,b.vc,b.R); } else band(0,cs.uMax,b.vc,b.r);
  }
  const sSpecs=strapSlotSpecs(P,cs.uMax);
  if(sSpecs.length){
    x.strokeStyle="#7A929E"; x.setLineDash([3,3]);
    const seen=new Set();
    for(const sl of sSpecs){ if(seen.has(sl.cu)) continue; seen.add(sl.cu);
      x.strokeRect(X(sl.cu-sl.wid/2),Y(maxV-4),sl.wid*k,(maxV-4)*k); }
    x.setLineDash([]);
    if(P.strapSlotSide==="L"||P.strapSlotSide==="R"){ x.fillStyle="#7A929E"; x.font="9px monospace"; x.fillText(`slots: ${P.strapSlotSide==="L"?"left":"right"} slider only`,X(0)+4,Y(maxV)+22); }
  }
  x.fillStyle="#7A929E"; x.font="9px monospace";
  x.fillText("u →",X(maxU)-18,Y(0)-4);
  x.fillText("v ↑",X(0)+4,Y(maxV)+10);
}

/* ---- scenario gating + dim sweep -------------------------------------
   applyScenarioGating sets the `disabled` flags that depend on WHICH
   scenario is active (rather than on a feature's own master toggle);
   syncGating then derives every visual dim from those flags, so there is
   no second list of rules to keep in step. A row dims when every control
   inside it is disabled (or when the control named by its data-gate is);
   a section's legend dims only when every control in it is disabled --
   so "off but re-enablable" (tab unchecked) still reads as available,
   while "not part of this build" (tab section under Through-body) goes
   fully dim. */
function applyScenarioGating(P,ctx){
  const tabOn=!!ctx.tabOn;
  // G0/G1 + section master: Chassis & body geometry is an opt-in to
  // EDITING, not a geometry switch -- the stored values stay in effect
  // either way, so turning it off never moves the part.
  const geoOn=$("chassisGeoEnabled").checked;
  $("chassisWidth").disabled=!geoOn||P.refMode!=="chassis";
  $("bodyWidth").disabled=!geoOn||P.refMode!=="body";
  for(const id of ["railSpacing","wheelbase","bodyRockerHeight","frontOverhang","rearOverhang"]) $(id).disabled=!geoOn;
  // G2: boss diameter only shapes something where a boss is actually built
  $("bossOD").disabled=!((P.bodyMountHolesEnabled&&P.mountStyle==="boss")||(tabOn&&P.tabMountStyle==="boss"));
  // G3: the gap is boss height / bracket standoff on the body's own mounts
  $("groundClearanceGap").disabled=!(P.bodyMountHolesEnabled&&(P.mountStyle==="boss"||P.bracketEnabled));
  // G4: the bracket's own dimensions follow its checkbox
  const brOn=P.bracketEnabled&&P.bodyMountHolesEnabled&&P.mountAxis!=="u";
  for(const id of ["bracketLeg","bracketThick","frameHoleDia"]) $(id).disabled=!brOn;
  // G5: hole diameter + insert bore are shared by body and tab holes, and
  // unused in a through-body-only build (that path has its own bolt dia)
  const holesUsed=P.bodyMountHolesEnabled||tabOn;
  $("mountHoleDia").disabled=!holesUsed;
  $("insertMode").disabled=!holesUsed;
  $("insertHoleDia").disabled=!holesUsed||!P.insertMode;
  // G6: the body's mount list also feeds the tab when the tab has no
  // positions of its own (legacy fallback) -- keep it live in that case
  const mountListOn=P.bodyMountHolesEnabled||(tabOn&&!(tabMountPositions&&tabMountPositions.length));
  $("addMount").disabled=!mountListOn;
  $("evenMounts").disabled=!mountListOn;
  // G7: the tab's corner radius needs a tab
  $("cornerRadiusTab").disabled=!P.roundCornersEnabled||!tabOn;
  for(const id of ["cornerRadiusTabTopFront","cornerRadiusTabTopRear","cornerRadiusTabBottomFront","cornerRadiusTabBottomRear"])
    $(id).disabled=!P.roundCornersEnabled||!tabOn;
  // G11: end shaping -- every sub-control follows the master, and the two
  // rear controls additionally need Mirror ends off
  const endOn=P.endShapeEnabled;
  for(const id of ["endCutAngleFront","endCutTipFront","endMirror","endCutSoft"]) $(id).disabled=!endOn;
  $("endCutAngleRear").disabled=!endOn||P.endMirror;
  $("endCutTipRear").disabled=!endOn||P.endMirror;
  // G8: nothing to clear when the body has no holes
  $("lipAutoClearHoles").disabled=!P.lipEnabled||!P.bodyMountHolesEnabled;
  // G9 (provisional -- re-applied against the real body overlap after the
  // build, see update()): the bridge is inert without a drop
  $("mountTabBridgeGap").disabled=!tabOn||!(P.mountTabDropZ>(ctx.bridgeThreshold||0));
  // v0.3.0 controls
  {
    const flatOn=!!P.flatBody;
    for(const id of ["thicknessFront","thicknessRear","thicknessPeak","thicknessOutboard","thicknessInboard","taperPeakPosition","taperSharpness",
                     "rockFaceExtra","shoulderWidth","contourFullness","undersideShape"]){
      if(flatOn){ $(id).disabled=true; $(id).title="Set by Flat slider"; }
      else if($(id).title==="Set by Flat slider") $(id).title="";
    }
    // v0.38.0 underside: what the shape in use doesn't read is greyed, with the reason in its tooltip
    const sided=flatSidedOn(P), ramps=rampsOn(P), FS="Set by the flat-sided underside (Rock-face shape)", RR="Set by the ramps (Rock-face shape)", CR="No effect with this underside: its ends stay square. End shape cuts them at an angle.";
    const gate=(id,off,why)=>{ const el=$(id); if(off){ el.disabled=true; if(why) el.title=why; } else if(el.title===FS||el.title===RR||el.title===CR) el.title=""; };
    for(const id of ["thicknessPeak","thicknessInboard","taperSharpness","shoulderWidth","contourFullness","intPadBoost","intPadLength","intPadShape","intPadBlend","intPadRamp"]) gate(id,sided,FS);
    gate("taperPeakPosition",ramps,sided?FS:RR); gate("fitTaperBolts",ramps,sided?FS:RR);
    for(const id of ["cornerRadiusBody","cornerRadiusBodyTopFront","cornerRadiusBodyTopRear","cornerRadiusBodyBottomFront","cornerRadiusBodyBottomRear"]) gate(id,shapedUnderside(P)&&bodyFlipped(P),CR);
    $("edgeSlope").disabled=flatOn||sided;
    for(const id of ["sideAngle","ridgeRound"]) $(id).disabled=!sided;
    $("rampOn").disabled=flatOn||sided;
    for(const id of ["rampFront","rampSame","flatRun"]) $(id).disabled=!ramps;
    $("rampRear").disabled=!ramps||P.rampSame;
    gate("copySkidBottom",ramps); if(!ramps) $("copySkidBottom").disabled=false; gate("fitBottom",ramps); if(!ramps) $("fitBottom").disabled=false;
    $("flatThickness").disabled=!flatOn;
    for(const id of ["pocketSkin","pocketRib","pocketBorder","pocketCell","pocketInfill"]) $(id).disabled=!P.pocketsOn;
    $("lipConstWall").disabled=!P.lipEnabled;
    // v0.50.0
    for(const id of ["edgeAngleRear","edgeAngleFront","edgeBendAt"]) $(id).disabled=!P.twoAngleOn;
    $("lipThicknessAuto").disabled=!P.lipEnabled;
    { const el=$("lipThickness"), a=P.lipEnabled&&P.lipThicknessAuto; if(a) el.disabled=true; el.title=a?"Set by Auto lip thickness":""; }
    $("endTabAuto").disabled=!P.endTabOn;
    for(const id of ["endWallThickness","endWallHeight"]) $(id).disabled=!P.endWallOn;
    $("endWallEnd").disabled=!(P.endWallOn||P.endTabOn);
    for(const id of ["endTabWidth","endTabHeight","endTabThickness","endTabProtrude","endTabOffsetU","endTabHoleDia","endTabHoleHeight"]) $(id).disabled=!P.endTabOn;
    { const el=$("endTabOffsetU"), a=P.endTabOn&&P.endTabAuto; if(a) el.disabled=true; el.title=a?"Set by Centre the end tab":""; }
    const rfTab=tabOn; // v0.8.1: frame tabs only (the end tab is never reinforced)
    $("tabReinfMode").disabled=!rfTab;
    const custom=rfTab&&P.tabReinfMode==="custom";
    for(const id of ["tabFilletOn","tabGussetOn","tabEmbedDeep"]) $(id).disabled=!custom;
    $("tabFilletRadius").disabled=!custom||!P.tabFilletOn;
    for(const id of ["tabGussetThickness","tabGussetHeight","tabGussetLength","tabGussetPitch","tabGussetEnds"]) $(id).disabled=!custom||!P.tabGussetOn;
  }
  syncGating();
}
function syncGating(){
  for(const row of document.querySelectorAll("#sl-pbody .row")){
    const gate=row.dataset.gate;
    const els=gate?gate.split(/\s+/).map(id=>$(id)):[...row.querySelectorAll("input,select,textarea")];
    row.classList.toggle("off", els.length>0 && els.every(el=>el&&el.disabled));
  }
  for(const fs of document.querySelectorAll("#sl-pbody fieldset")){
    const els=[...fs.querySelectorAll("input,select,button:not(.qtip):not(.secbtn)")];
    fs.classList.toggle("off", els.length>0 && els.every(el=>el.disabled));
  }
  for(const pair of [["mountList","addMount"],["intMountList","addIntMount"],["tabMountList","addTabMount"],
                     ["lipZoneList","addLipZone"],["fitCutList","addFitCut"]])
    $(pair[0]).classList.toggle("off",$(pair[1]).disabled);
}
/* v0.38.0: the slopes of the rock face, what they mean for sliding off, and the ramps' own numbers */
function undersideReadout(P){
  $("edgeSlopeV").textContent=P.edgeSlope.toFixed(1)+"°"; $("sideAngleV").textContent=P.sideAngle.toFixed(1)+"°";
  const q=rampLengths(P), L=P.sliderLength, sided=flatSidedOn(P);
  for(const id of ["rampFront","rampRear"]) $(id).max=L;
  if(document.activeElement!==$("flatRun")) $("flatRun").value=+q.run.toFixed(1);
  if(P.rampSame&&document.activeElement!==$("rampRear")) $("rampRear").value=P.rampFront;
  if(P.flatBody){ $("undersideInfo").textContent="Flat slider: the rock face is level, so it doesn't push the truck sideways."; return; }
  const s=undersideSlopes(P), pct=Math.round(s.under8*100), bits=[];
  bits.push(sided?`The side slopes ${P.sideAngle.toFixed(1)}° and the slider is ${bodyTopPlane(P,P.sliderWidth).toFixed(1)} mm deep.`:`At its deepest the face slopes ${s.min.toFixed(0)}° to ${s.max.toFixed(0)}° sideways, ${s.edge.toFixed(1)}° at the outboard edge.`);
  if(!sided&&P.edgeSlope>0&&edgeSlopeBuilt(P)<P.edgeSlope-0.05) bits.push(`The depth only allows an edge slope of ${edgeSlopeBuilt(P).toFixed(1)}°.`);
  if(P.taperOrientation==="toward") bits.push("This slopes toward the rock, so it pushes the truck into it.");
  else{
    const mu=Math.tan(s.min*Math.PI/180);
    bits.push(mu<0.02?"Part of it is level, so a stopped truck can park there.":`A stopped truck slides off unaided up to friction ${mu.toFixed(2)}.`);
    bits.push(`${pct} % of the width is under 8°.`);
  }
  if(rampsOn(P)&&q.run<=0) bits.push("The ramps meet, so there is no flat run.");
  $("undersideInfo").textContent=bits.join(" ");
}
let lastSingle=null, lastBuilt=null; // v0.28.0 (X3): lastPair was set on every build and never read
function update(){
  StyleCards.sync($("quickCards"));
  const P=readP();
  $("thicknessFrontV").textContent=P.thicknessFront.toFixed(1);
  $("thicknessRearV").textContent=P.thicknessRear.toFixed(1);
  $("thicknessPeakV").textContent=P.thicknessPeak.toFixed(1);
  $("taperPeakPositionV").textContent=P.taperPeakPosition.toFixed(2);
  $("taperSharpnessV").textContent=P.taperSharpness.toFixed(2);
  $("thicknessOutboardV").textContent=P.thicknessOutboard.toFixed(1);
  $("thicknessInboardV").textContent=P.thicknessInboard.toFixed(1);
  $("bossODV").textContent=P.bossOD.toFixed(1);
  $("bracketLegV").textContent=P.bracketLeg;
  $("bracketThickV").textContent=P.bracketThick.toFixed(1);
  $("mountTabLengthV").textContent=P.mountTabLength;
  $("mountTabWidthV").textContent=P.mountTabWidth.toFixed(1);
  $("mountTabThicknessV").textContent=P.mountTabThickness.toFixed(1);
  $("mountTabAngleV").textContent=P.mountTabAngle;
  $("mountTabHoleInsetV").textContent=P.mountTabHoleInset.toFixed(1);
  $("mountTabDropZV").textContent=P.mountTabDropZ.toFixed(1);
  $("mountTabTopTiltV").textContent=P.mountTabTopTilt.toFixed(1);
  $("mountTabBottomTiltV").textContent=P.mountTabBottomTilt.toFixed(1);
  $("cornerRadiusBodyV").textContent=P.cornerRadiusBody.toFixed(1);
  $("cornerRadiusTabV").textContent=P.cornerRadiusTab.toFixed(1);
  $("lipHeightV").textContent=P.lipHeight.toFixed(1);
  $("lipThicknessV").textContent=P.lipThickness.toFixed(1);
  $("lipAngleV").textContent=(P.lipAngle>0?"+":"")+P.lipAngle.toFixed(2)+"°";
  $("lipHeightFrontV").textContent=P.lipHeightFront.toFixed(1);
  $("lipHeightRearV").textContent=P.lipHeightRear.toFixed(1);
  {
    lipModePrev=P.lipAngleMode; // keep the mode-switch seeding in step with restores/resets
    const ln=lipLine(P,P.sliderLength), hm=(P.lipAngleMode==='heights');
    $("lipHeightLbl").textContent=(!hm&&P.lipAngle!==0)?"Lip height (at pivot)":"Lip height";
    const fmt=(h,raw)=>{ const c=Math.abs(h-raw)>1e-6; return `<span class="${c?'warnTxt':''}">${h.toFixed(1)} mm${c?' (limit)':''}</span>`; };
    const sgn=ln.angle>0?"+":"";
    $("lipAngleHint").innerHTML=!P.lipEnabled?"Lip off."
      : ln.flat ? `Level, ${ln.front.toFixed(1)} mm all along. To match a tilted body, measure the gap between the slider's top and the body at each end, then use Front &amp; rear heights (or angle = atan((rear − front) ÷ ${P.sliderLength.toFixed(0)})).`
      : `Front ${fmt(ln.front,ln.rawFront)} · Rear ${fmt(ln.rear,ln.rawRear)} · ${sgn}${ln.angle.toFixed(2)}° (${ln.angle>0?'rear':'front'} higher)`
        +(hm?``:` · pivot at x = ${ln.xp.toFixed(0)} mm`);
  }
  $("rockFaceExtraV").textContent=P.rockFaceExtra.toFixed(1);
  $("shoulderWidthV").textContent=P.shoulderWidth.toFixed(1);
  $("contourFullnessV").textContent=P.contourFullness.toFixed(2);
  undersideReadout(P);
  { const landCut=landsHoldCut(P);
    const q=P._twoAngle, held=q&&Math.abs(q.bend-P.edgeBendAt)>0.05, idle=q?fitCuts.filter(c=>c.edge==="outboard"&&c.type!=="relief").length:0;
    $("twoAngleInfo").textContent=!q?"Off: the edge follows the cuts below."
      :`${P.sliderWidth.toFixed(1)} mm wide at the back, ${(P.sliderWidth-q.rear*(P.sliderLength-q.bend)).toFixed(1)} at the bend, ${q.frontWidth.toFixed(1)} at the front.${held?` The bend is held at ${q.bend.toFixed(0)} mm, 5 mm from the end.`:""}${idle?` It replaces ${idle===1?"your outboard Through cut":`your ${idle} outboard Through cuts`} until you switch it off. Switch ${idle===1?"it":"them"} to Inboard to cut the frame side.`:""}${landCut?" Inboard cuts leave the edge whole at the frame screws.":""}`;
    [...$("fitCutList").children].forEach((row,i)=>{ const c=fitCuts[i], off=!!q&&!!c&&c.edge==="outboard"&&c.type!=="relief"; row.style.opacity=off?"0.4":""; row.title=off?"Replaced by Two-angle edge. Switch it to Inboard to use it":""; }); }
  $("endCutAngleFrontV").textContent=P.endCutAngleFront.toFixed(0)+"\u00b0";
  $("endCutAngleRearV").textContent=P.endCutAngleRear.toFixed(0)+"\u00b0";
  $("endCutTipFrontV").textContent=P.endCutTipFront.toFixed(1);
  $("endCutTipRearV").textContent=P.endCutTipRear.toFixed(1);
  $("endCutSoftV").textContent=P.endCutSoft.toFixed(1);
  $("intBoltHeightV").textContent=P.intBoltHeight.toFixed(1);
  $("intSeatWallV").textContent=P.intSeatWall.toFixed(1);
  $("intPadBoostV").textContent=P.intPadBoost.toFixed(1);
  $("intPadLengthV").textContent=P.intPadLength.toFixed(0);
  $("hudstyle").textContent=P.style;
  $("hudref").textContent=P.refMode;

  {
    const f=endCutFront(P), r=endCutRear(P);
    const tipMin=endCutTipMin(P);
    $("endCutHint").textContent = !P.endShapeEnabled ? "Off \u2014 the ends stay square."
      : (!f&&!r) ? "Set a cut angle above 0 to start the plane."
      : `Front ${f?f.angle+"\u00b0 at "+f.tip.toFixed(1)+"mm":"\u2014"} \u00b7 rear ${r?r.angle+"\u00b0 at "+r.tip.toFixed(1)+"mm":"\u2014"} \u00b7 ramp reaches ${endCutReach(P).toFixed(0)}mm in. Shallower angles reach further. The corner at the very tip is rounded by Body corner radius, not Soft edge.`;
  }

  const needsTube=(P.style==="tube"||P.style==="doubletube"||P.style==="competition");
  const needsTapered=(P.style==="tapered-rail");
  const needsArch=(P.style==="smoothArch");
  const isPlateLike=PLATE_STYLES.has(P.style);
  const tabCapable=isPlateLike||needsTapered||needsArch; // has a well-defined inboard edge to attach a tab to
  $("thicknessFront").disabled=!needsTapered;
  $("thicknessRear").disabled=!needsTapered;
  $("thicknessPeak").disabled=!needsTapered;
  $("taperPeakPosition").disabled=!needsTapered;
  $("taperSharpness").disabled=!needsTapered;
  $("thicknessOutboard").disabled=!needsTapered;
  $("thicknessInboard").disabled=!needsTapered;
  // taperOrientation has something to orient on every style except the
  // three round-cross-section rails with no curve or taper at all --
  // tube/competition are plain circles (rotating sample points is a
  // visual no-op) and double-tube shares that same round profile -- and
  // Smooth Arch, whose thickness field and rounded cross-section are
  // both symmetric (proximity-to-nearest-mount, and centered-width
  // crown), so there's no asymmetric feature to flip either.
  $("taperOrientation").disabled=(P.style==="tube"||P.style==="competition"||P.style==="doubletube"||needsArch);
  $("insertHoleDia").disabled=!P.insertMode;
  // Body mount holes off greys out every control that only affects the
  // main body's own holes/bosses/brackets -- Mounting-hole diameter
  // and the mounting-point list stay active regardless since the
  // frame-mount tab reuses both.
  // through-bolt now works on every style (see throughHoleCut/
  // clipPolygonHalf) -- the style-specific restriction that used to grey
  // out the Through-bolt option outside Flat is gone; only Body mount
  // holes being off makes this control moot.
  $("mountStyle").disabled=!P.bodyMountHolesEnabled;
  $("mountAxis").disabled=!P.bodyMountHolesEnabled;
  $("holeOffset").disabled=!P.bodyMountHolesEnabled;
  $("bracketEnabled").disabled=(P.mountAxis==="u")||!P.bodyMountHolesEnabled;
  const integratedOn=P.frameMountStyle==="integrated";
  $("mountTabEnabled").disabled=!tabCapable||integratedOn;
  const tabOn=tabCapable&&P.mountTabEnabled&&!integratedOn;
  for(const id of ["intFrameSide","intBoltDia","intHeadDia","intBoltHeight","intSeatWall","intPadBoost","addIntMount","evenIntMounts","clearIntHeights"]) $(id).disabled=!integratedOn;
  $("intPadLength").disabled=!integratedOn||!(P.intPadBoost>0)||P.intPadShape==="long";
  $("intPadRamp").disabled=!integratedOn||!(P.intPadBoost>0)||P.intPadShape!=="long";
  $("intPocketChamfer").disabled=!integratedOn||P.intBoreStyle==="plain";
  $("fitTaperBolts").disabled=!integratedOn||!!P.flatBody;
  $("intPadShape").disabled=!integratedOn||!(P.intPadBoost>0);
  $("intPadBlend").disabled=!integratedOn||!(P.intPadBoost>0);
  for(const id of ["strapSlotSide","strapLayout","strapCount","strapSlotLength","strapSlotWidth","strapOffsetX"]) $(id).disabled=!P.strapSlotsEnabled;
  { const si=$("strapSideInfo"); if(si){ const one=P.strapSlotsEnabled&&P.strapSlotSide!=="both";
    si.hidden=!one; si.textContent=one?`Slots on the ${P.strapSlotSide==="L"?"left":"right"} slider only. The ${P.strapSlotSide==="L"?"right":"left"} slider is built without them, so the two files differ.`:""; } }
  $("strapSpacing").disabled=!P.strapSlotsEnabled||!(P.strapCount>1);
  $("strapSlotInset").disabled=!P.strapSlotsEnabled||P.strapLayout==="center";
  $("mountTabLengthMode").disabled=!tabOn;
  $("mountTabLength").disabled=!tabOn||P.mountTabLengthMode!=="custom";
  $("mountTabOffsetX").disabled=!tabOn||P.mountTabLengthMode!=="custom";
  $("mountTabWidth").disabled=!tabOn;
  $("mountTabThickness").disabled=!tabOn;
  $("mountTabAngle").disabled=!tabOn;
  $("mountTabHoleInset").disabled=!tabOn;
  $("wallPosition").disabled=!tabOn;
  $("tabMountStyle").disabled=!tabOn;
  $("mountTabDropZ").disabled=!tabOn;
  $("mountTabBridgeGap").disabled=!tabOn;
  $("mountTabFlattenTop").disabled=!tabOn;
  $("mountTabFlattenBottom").disabled=!tabOn;
  $("mountTabTopTilt").disabled=!tabOn;
  $("mountTabBottomTilt").disabled=!tabOn;
  $("addTabMount").disabled=!tabOn;
  $("evenTabMounts").disabled=!tabOn;
  $("clearTabInsets").disabled=!tabOn;
  // G12: an active frame hardware pattern owns hole placement for whichever
  // mount style is live. Everything it drives is greyed out rather than left
  // editable-but-ignored, so a number on screen can never disagree with the
  // geometry -- including the tab reach and both flatten/tilt pairs, which
  // railPatternNormalizeP overwrites in P.
  const patOn=railPatternActive(P);
  const patTab=patOn&&P.frameMountStyle!=='integrated';
  const patInt=patOn&&P.frameMountStyle==='integrated';
  for(const id of ["railPatternSet","railPatternFlip","railPatternMargin","railPatternAlign"]) $(id).disabled=!patOn;
  $("railPatternAnchorX").disabled=!patOn||P.railPatternAlign!=='fixed';
  $("railPatternBodyRise").disabled=!patOn||!patTab;
  $("railPatternUnlock").disabled=!patOn;
  $("railPatternSink").disabled=!patTab;
  $("railPatternFitBody").disabled=!patInt;
  // the pattern states the body's rise; the tab's own drop is the same
  // number upside down, so it stops being separately editable
  if(patTab) $("mountTabDropZ").disabled=true;
  // frame-bolt geometry is live whenever anything is bored through the body,
  // which now includes a tab build whose low holes have sunk into it
  if(patTab && railPatternBodySpecs(P,P.sliderWidth).length){
    for(const id of ["intBoltDia","intHeadDia","intSeatWall","intBoreStyle","intFrameSide"]) $(id).disabled=false;
  }
  if(patTab){
    for(const id of ["mountTabWidth","mountTabHoleInset","mountTabFlattenTop","mountTabFlattenBottom",
                     "mountTabTopTilt","mountTabBottomTilt","mountTabAngle","addTabMount","evenTabMounts","clearTabInsets"])
      $(id).disabled=true;
  }
  if(patInt){
    for(const id of ["intBoltHeight","addIntMount","evenIntMounts","clearIntHeights"]) $(id).disabled=true;
  } else {
    for(const id of ["addIntMount","evenIntMounts","clearIntHeights"]) $(id).disabled=!integratedOn;
    $("intBoltHeight").disabled=!integratedOn;
  }
  $("intBoreStyle").disabled=!integratedOn;

  // Counterbore only means anything where a through-bolt hole actually
  // exists. The body's own counterbore (counterboreEnabled/Diameter/Depth/
  // ScrewPreset) is capable only from the main body's own holes now --
  // the frame-mount tab has its own fully independent counterbore set
  // below, per tab-independent-through-bolt-counterbore-and-spacing-spec.md.
  // horizontal mount axis bores in past the outboard edge rather than
  // down through the top surface -- counterboreCut's own body-hole path
  // only applies when mountAxis isn't 'u' (see cbOn in buildSliderMesh).
  const bodyHolesThrough=P.bodyMountHolesEnabled && P.mountStyle==="through" && P.mountAxis!=="u";
  $("counterboreEnabled").disabled=!bodyHolesThrough;
  const cbOn=bodyHolesThrough&&P.counterboreEnabled;
  $("counterboreScrewPreset").disabled=!cbOn;
  $("counterboreDiameter").disabled=!cbOn||P.counterboreScrewPreset!=="custom";
  $("counterboreDepth").disabled=!cbOn||P.counterboreScrewPreset!=="custom";

  // Enhancement 1 -- rounded corners: the two global sliders and all 8
  // per-corner overrides are moot with the master toggle off.
  $("cornerRadiusBody").disabled=!P.roundCornersEnabled;
  $("cornerRadiusTab").disabled=!P.roundCornersEnabled;
  for(const id of ["cornerRadiusBodyTopFront","cornerRadiusBodyTopRear","cornerRadiusBodyBottomFront","cornerRadiusBodyBottomRear",
    "cornerRadiusTabTopFront","cornerRadiusTabTopRear","cornerRadiusTabBottomFront","cornerRadiusTabBottomRear"]) $(id).disabled=!P.roundCornersEnabled;

  // Enhancement 2 -- lip: every sub-control is moot with the lip off.
  $("lipSide").disabled=!P.lipEnabled;
  $("lipEdge").disabled=!P.lipEnabled;
  // lip top edge: angle mode uses height+angle(+pivot); heights mode uses
  // the two end heights. A greyed-out control never changes the geometry.
  {
    const hm=P.lipAngleMode==='heights';
    $("lipAngleMode").disabled=!P.lipEnabled;
    $("lipHeight").disabled=!P.lipEnabled||hm;
    $("lipAngle").disabled=!P.lipEnabled||hm;
    $("lipPivot").disabled=!P.lipEnabled||hm||P.lipAngle===0;
    $("lipPivotX").disabled=!P.lipEnabled||hm||P.lipAngle===0||P.lipPivot!=="custom";
    $("lipHeightFront").disabled=!P.lipEnabled||!hm;
    $("lipHeightRear").disabled=!P.lipEnabled||!hm;
  }
  $("lipThickness").disabled=!P.lipEnabled;
  $("lipAutoClearHoles").disabled=!P.lipEnabled;
  $("addLipZone").disabled=!P.lipEnabled;

  // Tab's own Mount hole style/counterbore -- fully independent of the
  // body's, per Goal 1/2 of tab-independent-through-bolt-counterbore-and-
  // spacing-spec.md. Tab holes default to through-drilled (tabMountStyle
  // defaults "through") regardless of the body's own mountStyle.
  const tabHolesThrough=tabOn && P.tabMountStyle==="through";
  $("tabCounterboreEnabled").disabled=!tabHolesThrough;
  const tabCbOnUI=tabHolesThrough&&P.tabCounterboreEnabled;
  $("tabCounterboreScrewPreset").disabled=!tabCbOnUI;
  $("tabCounterboreDiameter").disabled=!tabCbOnUI||P.tabCounterboreScrewPreset!=="custom";
  $("tabCounterboreDepth").disabled=!tabCbOnUI||P.tabCounterboreScrewPreset!=="custom";
  // v0.36.0: say how much tab is left under the bolt heads when that is little (a saved design keeps its depth)
  { const thick=P.mountTabThickness, best=tabCbDepth(thick), say=(id,on,d)=>{ const left=thick-d, thin=on&&left<TAB_CB_THIN-1e-6, el=$(id); el.hidden=!thin;
      if(thin) el.textContent=`${Math.max(0,left).toFixed(1)} mm of the ${thick.toFixed(1)} mm tab is left under the bolt head. ${best<d-0.05&&thick>=3.6?`A depth of ${best.toFixed(1)} leaves ${(thick-best).toFixed(1)}`:"A thicker tab holds better"}.`; };
    say("skidTabCbInfo",P.frameMountStyle==="skid"&&$("skidTabCbore").checked,+$("skidTabCbDepth").value||0);
    say("tabCbInfo",tabCbOnUI,P.tabCounterboreDepth||0); tabThkWas=thick; }

  // ---- scenario gating (see remove-length-warning-and-scenario-greyout.md
  // §2.4) -- the rules above cover the feature master toggles; these cover
  // the controls that are only meaningful in some scenarios, and the sweep
  // at the end turns every `disabled` flag in this whole block into a
  // visibly dimmed row/section. Values are never cleared: readP() still
  // reads a disabled input and the hash still saves it, so switching a
  // feature off and back on restores the user's numbers.
  applyScenarioGating(P,{tabOn,integratedOn,bridgeThreshold:2});
  linkGating(P);
  updateSectionSummaries(P,{tabOn,integratedOn});

  if(!(P.sliderLength>20)||!(P.sliderWidth>2)){
    $("note").className="bad";
    $("note").textContent="Slider length and width must both be positive and reasonable.";
    return;
  }
  // Enhancement 2 -- lipSide (left/right/both): buildSliderMesh only ever
  // produces ONE side's local-space geometry per call (the pair is built
  // by mirroring that single build across Y below -- see mirrorY) so
  // "just one side gets the lip" can't be decided inside buildSliderMesh
  // itself. "built" below (world, unmirrored) is the side exportSTL calls
  // "R"; its mirror image is "L". When both sides want the same lip state
  // (the common case: lipSide=both, or the lip is off entirely) a single
  // build is mirrored as before, byte-identical to pre-lip behavior. Only
  // when the two sides actually differ (lipSide=left or right) is a
  // second, independent build made for the other side.
  const lipWantR = !!P.lipEnabled && P.lipSide!=='left';
  const lipWantL = !!P.lipEnabled && P.lipSide!=='right';
  /* v0.25.0: strap slots on one slider only (strapSlotSide "L" / "R"); "both" builds exactly as before */
  const strapWantR = !!P.strapSlotsEnabled && P.strapSlotSide!=="L";
  const strapWantL = !!P.strapSlotsEnabled && P.strapSlotSide!=="R";
  /* Combined app, Match skid (spec §5.6): each side's tab comes from its own
     skid face. When the two faces are identical (the common case) one build
     is mirrored exactly as before; otherwise the left side gets its own build. */
  const SK=P._sk, tabR=Link.tabBuilder(P,"R"), tabL=Link.tabBuilder(P,"L");
  let built, builtL;
  try{ built=buildSliderMesh(Object.assign({},P,{_lipActiveThisSide:lipWantR,strapSlotsEnabled:strapWantR},tabR?{_tabBuild:tabR}:{})); }
  catch(e){ $("note").className="bad"; $("note").textContent="Build error: "+e.message; console.error(e); return; }

  /* v0.3.5: a down lip is on the rock-face side, so lay the part flat face
     down for printing (lip pointing up in the printer) -- unless a tab rises
     from the flat face, where the rail-side note applies instead */
  const lipDownPrint=P.lipEnabled&&P.lipDir==="down"&&!(SK&&SK.skidMode)&&P.frameMountStyle!=="skid"&&!(P.mountTabEnabled&&P.frameMountStyle!=="integrated");
  const toWorld=pos=>lipDownPrint?flipWorldZ(mapToWorld(P,pos)):mapToWorld(P,pos);
  const world=toWorld(built.pos);
  let mirrored;
  if(lipWantL===lipWantR && strapWantL===strapWantR && !(SK&&SK.skidMode&&!SK.same)){
    mirrored=mirrorY(world); builtL=built;
  } else {
    try{ builtL=buildSliderMesh(Object.assign({},P,{_lipActiveThisSide:lipWantL,strapSlotsEnabled:strapWantL},tabL?{_tabBuild:tabL}:{})); }
    catch(e){ $("note").className="bad"; $("note").textContent="Build error: "+e.message; console.error(e); return; }
    mirrored=mirrorY(toWorld(builtL.pos));
  }
  // v0.28.0 (E4): the pair's triangle count comes from the two lengths; no joined copy is made just to count it
  lastSingle=world; lastBuilt={P,built,builtL,world,mirrored,strapSide:strapWantL!==strapWantR?(strapWantL?"L":"R"):null,lipSideOnly:lipWantL!==lipWantR?(lipWantL?"L":"R"):null};

  try{ Shell.onSliderUpdate(lastBuilt); }catch(e){ console.error("3D preview mesh failed:", e); }
  drawCrossSection(P,built.cs,built.mounts,built.bossR,built.holeR);
  drawRailPatternView(P);
  const railRep=railPatternReport(P);
  $("railPatternInfo").innerHTML=railRep.html;
  linkPanel(P,built);
  reliefPanel(P,built);

  // manifoldReport has been in this file as an unused diagnostic; run it on
  // every build so a mesh that isn't watertight is visible HERE rather than
  // discovered in a slicer. Cheap next to the build itself (one Map pass
  // over the triangle soup).
  const mRep=manifoldReport(built.pos);
  const vol=meshVolume(built.pos); // mm^3, one side
  // rough print-time heuristic: assume ~9 cm^3/hr for a 0.6mm-class nozzle at
  // a sane structural speed/flow, scaled by nozzle area vs a 0.6mm reference
  const flowRef=9.0, flowScale=(P.nozzle/0.6);
  const timeMin=(vol/1000)/(flowRef*flowScale)*60;

  const minSection=needsTube?( (P.style==="competition")?Math.max(P.tubeDiameter*0.55,2.5)*2:P.tubeDiameter )
    :needsTapered?Math.min(P.thicknessFront,P.thicknessRear,P.thicknessOutboard)+(P.rockFaceExtra||0)
    :needsArch?P.archSpanThickness
    :P.plateThickness;
  // v0.38.0: what is shown is measured from the shape. The settings miss the outboard tip corners, where both tapers meet.
  const thinnest=needsTapered?thinnestOf(P):minSection;
  const lines=minSection/P.nozzle, thinLines=thinnest/P.nozzle;
  // Rough clamp-warning heuristic: mirrors counterboreCut's own
  // minWall=max(0.6, rPilot*0.3) margin against the THINNEST local
  // material this style can present (minSection -- exact per-mount
  // local thickness varies for the continuously-varying styles, so this
  // flags "could be clamped somewhere" rather than pinpointing exactly
  // where; the actual geometry always clamps precisely, per hole,
  // regardless of what this note says).
  const cbMinWall=Math.max(0.6,(P.mountHoleDia/2)*0.3);
  const cbClamped=P.counterboreDepth>(minSection-cbMinWall-0.05);
  // no boss exists on the body at all when Body mount holes is off -- the
  // boss-wall-thickness metric/warning is meaningless then.
  const bossWall=P.bodyMountHolesEnabled ? (P.bossOD/2-(P.insertMode?P.insertHoleDia:P.mountHoleDia)/2) : null;
  const tabLines=tabOn?P.mountTabThickness/P.nozzle:Infinity;
  const tabHoleR=(P.insertMode?P.insertHoleDia:P.mountHoleDia)/2;
  const tabHoleOOR=tabOn&&((P.mountTabHoleInset-tabHoleR<0)||(P.mountTabHoleInset+tabHoleR>P.mountTabWidth));
  // same overlap convention buildSliderMesh uses to decide whether a drop
  // is absorbed by the normal fusion margin or actually needs the bridge.
  const overlapBody=Math.max(2,built.cs.plateT*0.5);
  /* The drop only separates the tab when it carries the tab's band clear of
     the body. Under a pattern the drop IS the body's rise, and the tab keeps
     sliding down the body's frame-side face rather than off it, so measure
     the real overlap instead of assuming the drop broke it. */
  let tabStillBonded=false;
  if(tabOn&&railPatternActive(P)){
    const sp2=mountTabSpan(P), xm=(sp2[0]+sp2[1])/2;
    const ep2=mountTabEdgeProfile(P,built.cs,sp2[0],sp2[1]);
    const bandLo=ep2.topAt(xm)-P.mountTabDropZ, bandHi=ep2.bottomAt(xm)-P.mountTabDropZ;
    const vTop=inboardTopAt(P,built.cs,xm), vBot=vTop-taperedRailThicknessAt(P,xm,0,built.cs.uMax);
    tabStillBonded=Math.min(bandHi,vTop)-Math.max(bandLo,vBot)>=1.0;
  }
  const tabDisconnected=tabOn&&P.mountTabDropZ>overlapBody&&!P.mountTabBridgeGap&&!tabStillBonded;
  // G9 needs the real body overlap, which only exists after the build
  $("mountTabBridgeGap").disabled=!tabOn||!(P.mountTabDropZ>overlapBody);
  linkGating(P);
  syncGating();
  // recomputed via the same shared helper buildMountTab/buildTabDropBridge
  // use, so this warning can never disagree with the actual geometry.
  const tabTiltClamped=tabOn&&(P.mountTabTopTilt||P.mountTabBottomTilt)&&mountTabEdgeProfile(P,built.cs,...mountTabSpan(P)).tiltClamped;
  // Goal 2 (tab-through-bore-boss-removal-spec.md): the tab's own
  // counterbore clamp reads the tab's OWN true local thickness
  // (mountTabThickness), independent of minSection above (the main body's
  // thinnest material) -- same minWall margin buildMountTab's own clamp
  // uses (max(0.6, pilotRadius*0.3)) -- so a tight tab doesn't silently
  // borrow the main body's headroom, or vice versa.
  const tabThickForClamp=Math.max(0.6,P.mountTabThickness);
  const tabCbMinWall=Math.max(0.6,tabHoleR*0.3);
  const tabCbClamped=tabHolesThrough&&P.tabCounterboreEnabled&&P.tabCounterboreDepth>(tabThickForClamp-tabCbMinWall-0.05);

  $("mTime").innerHTML=timeMin.toFixed(0)+'<span class="u">min</span>';
  $("mLines").textContent=thinLines.toFixed(1)+"×";
  $("mLines").parentElement.title=`The thinnest spot of the body, ${thinnest.toFixed(1)} mm, in nozzle widths. On a tapered slider it is the outboard corner of a tip.`;
  $("mBoss").innerHTML=bossWall!=null ? (bossWall.toFixed(1)+'<span class="u">mm</span>') : '—';
  $("mTri").textContent=((world.length+mirrored.length)/9).toLocaleString();
  { const sm=smoothnessOf(P); lastSmooth=sm;
    $("mSmooth").innerHTML=sm?`${sm.slope.toFixed(0)}°<span class="u"> · R${isFinite(sm.radius)?sm.radius.toFixed(0):"∞"}${sm.saddle>0.05?" · saddle":""}</span>`:"—";
    $("mSmoothBox").className="m"+(sm&&(sm.slope>15||sm.radius<60||sm.saddle>0.05)?" warn":"");
    if(sm) $("mSmoothBox").title=`Rock face, lowest line along the slider (tips and end cuts excluded): steepest slope ${sm.slope.toFixed(1)}°, tightest curve R ${isFinite(sm.radius)?sm.radius.toFixed(0):"∞"} mm${sm.saddle>0.05?`, a ${sm.saddle.toFixed(1)} mm saddle between the bolts`:""}. Smooth: ≤ 15° and ≥ R60.`; }

  $("mLines").parentElement.className="m"+(lines<3||thinLines<1?" bad":lines<4||thinLines<2?" warn":"");
  $("mBoss").parentElement.className="m"+(bossWall==null?"":bossWall<1.2?" bad":bossWall<2?" warn":"");

  const intBoltSpecsUI=integratedBoltSpecs(P,P.sliderWidth);
  const intBadBolt=intBoltSpecsUI.find(b=>!b.fitsWall);
  const strapSpecsUI=strapSlotSpecs(P,P.sliderWidth);
  // Per-row resolved readouts: what each bolt/hole actually ended up at
  // after the clamp, so a clamped row shows it on the row instead of only
  // in the status note.
  {
    const rows=document.querySelectorAll('#sl-intMountList .res');
    intBoltSpecsUI.forEach((b,i)=>{
      const el=rows[i]; if(!el) return;
      const hf=(b.hFace!=null)?b.hFace:b.vc;
      const face=(P.taperSide==='under')?"below the flat face":"above the flat face";
      el.textContent=hf.toFixed(1);
      el.classList.toggle("warn",Math.abs(hf-b.want)>0.05);
      el.title=Math.abs(hf-b.want)>0.05
        ? `requested ${b.want.toFixed(1)}mm, clamped to ${hf.toFixed(1)}mm by ${b.localH.toFixed(1)}mm of local material`
        : `${hf.toFixed(1)}mm ${face}`;
    });
    for(let i=intBoltSpecsUI.length;i<rows.length;i++){ rows[i].textContent=""; rows[i].classList.remove("warn"); }
  }
  {
    const rows=document.querySelectorAll('#sl-tabMountList .res');
    const gi=+P.mountTabHoleInset;
    tabMountPositions.forEach((m,i)=>{
      const el=rows[i]; if(!el) return;
      const e=mountEntry(m);
      el.textContent=(e.h==null?gi:e.h).toFixed(1);
      el.title=(e.h==null?"inherits the default inset":"this hole's own inset")+", mm in from the free edge";
    });
  }
  const strapHitsBolt=intBoltSpecsUI.some(b=>strapSpecsUI.some(sl=>Math.abs(sl.cx-b.mx)<sl.len/2+b.R+0.5));
  const fitHitsBolt=intBoltSpecsUI.find(b=>{ const f=bodyFootprintAt(P,b.mx,P.sliderWidth); return b.frameOutboard ? f[1]<P.sliderWidth-0.05 : f[0]>0.05; });
  // End shape: the resolved tip is floored for printability, so tell the
  // user when their typed value was the one that got raised.
  let endCutFeather=null;
  {
    const tipMin=endCutTipMin(P);
    const f=endCutFront(P), r=endCutRear(P);
    if(f && f.rawTip<tipMin-1e-6) endCutFeather={end:"Front",raw:f.rawTip,min:tipMin};
    else if(r && r.rawTip<tipMin-1e-6) endCutFeather={end:"Rear",raw:r.rawTip,min:tipMin};
  }
  // ...and when a cut runs in under the tab, which attaches to the body's
  // own local top and so ends up hanging off a surface that isn't there.
  let endCutUnderTab=null;
  if(tabOn && endCutActive(P)){
    // taperedRailThicknessAt already HAS the cut folded in, so the cut
    // attach line has to be compared against an uncut evaluation of the
    // same field -- not against itself, which can never differ.
    const Praw=Object.assign({},P,{endShapeEnabled:false});
    const [ta,tb]=mountTabSpan(P);
    // Judge by what is LEFT, not by the fraction removed: at the extreme
    // tip the body is only a few mm thick anyway, so any cut removes a
    // large fraction there without that meaning anything. The real problem
    // is the tab bonding to less material than a bonded wall needs.
    const minBond=Math.max(1.5,(+P.nozzle||0.6)*2.5);
    let worstLeft=Infinity, worstX=0, cutBites=false;
    for(let x=ta;x<=tb;x+=2){
      const cut=taperedRailThicknessAt(P,x,0,P.sliderWidth);
      const raw=taperedRailThicknessAt(Praw,x,0,P.sliderWidth);
      if(raw-cut>0.05){ cutBites=true; if(cut<worstLeft){ worstLeft=cut; worstX=x; } }
    }
    if(cutBites && worstLeft<minBond) endCutUnderTab=(worstX<P.sliderLength/2)?"front":"rear";
  }
  // Lip top edge: tell the user when the sloped line ran into a limit, or
  // stands tall enough on a thin wall to be fragile.
  let lipWarn=null, rimGap=null;
  // a Relief cut so deep that under 1 mm of slider is left: the lip or end wall has nothing to stand on there and is left out
  { const both=[built,builtL].filter(Boolean), L=both.map(b=>b.lipInfo).filter(q=>q&&q.gap>0.05).sort((p,q)=>q.gap-p.gap)[0], W=both.map(b=>b.rimInfo&&b.rimInfo.wallGap).find(Boolean), T=both.some(b=>b.rimInfo&&b.rimInfo.tabLeftOut);
    const part=(gone,all,name)=>gone>all-0.05?`the ${name}`:`${gone<1?"under 1":gone.toFixed(0)} mm of the ${name}`;
    const gone=[L?part(L.gap,L.run,"lip"):null,W?part(W.width-W.built,W.width,"end wall"):null,T?"the end tab":null].filter(Boolean), t=gone.join(gone.length>2?", ":" and ");
    if(gone.length) rimGap=`${t[0].toUpperCase()+t.slice(1)} ${gone.length>1?"are":"is"} left out: the Relief cut leaves under 1 mm of slider there to hold ${gone.length>1?"them":"it"}. Make the relief shallower or the slider thicker.`; }
  if(P.lipEnabled){
    const ln=lipLine(P,P.sliderLength);
    if(ln.clampedLow||ln.clampedHigh){
      const low=ln.clampedLow, lim=low?LIP_H_MIN:LIP_H_MAX;
      const endLow=low ? (ln.rawFront<ln.rawRear?"front":"rear") : (ln.rawFront>ln.rawRear?"front":"rear");
      const xk=ln.kinks.length?ln.kinks.find(x=>Math.abs(ln.raw(x)-lim)<1e-6):null;
      lipWarn=`Lip ${ln.mode==='heights'?'heights':'angle'} ${low?'bottoms the lip out at':'tops the lip out at'} ${lim.toFixed(0)} mm`
        +(xk!=null?` from x = ${xk.toFixed(0)} mm to the ${endLow} end`:` at the ${endLow} end`)
        +(low?`, it never goes below the flat face. Reduce the angle, raise Lip height, or move the pivot toward the ${endLow} end.`:`, reduce the angle or Lip height.`);
    } else if(!ln.flat && Math.max(ln.front,ln.rear)>8*Math.max(0.4,P.lipThickness)){
      lipWarn=`The lip stands ${Math.max(ln.front,ln.rear).toFixed(1)} mm tall on a ${P.lipThickness.toFixed(1)} mm wall at its high end, likely to flex or snap. Thicken the lip or lower that end.`;
    }
  }
  // v0.50.0: the two-angle edge and a lip too thin for its height
  let edgeWarn=null;
  if(P._twoAngle){
    if(P._twoAngle.frontWidth<18) edgeWarn=`The front is only ${P._twoAngle.frontWidth.toFixed(0)} mm wide. Widen the slider, shorten it, or use smaller angles.`;
    else if(P.flatBody&&tabOn&&P.sliderWidth>45&&(P.flatThickness<5||P.mountTabThickness<7)) edgeWarn=`A plate ${P.sliderWidth.toFixed(0)} mm wide puts more load on the frame tab. Use a 5 mm plate and a 7 mm tab.`;
    else if(P.flatBody&&tabOn&&((inboardLands(P,P.sliderWidth)||{}).tabs||[[0,50]]).reduce((s,t)=>s+t[1]-t[0],0)<50) edgeWarn="The inboard cuts leave little frame tab. Shorten them, or use the shaped bottom under Presets.";
    else if(P.lipEnabled&&!lipWarn){ const q=lipLine(P,P.sliderLength), h=Math.max(q.front,q.rear), t=lipAutoThickness(h); if(P.lipThickness<t-0.01) edgeWarn=`A ${h.toFixed(1)} mm lip at ${P.lipThickness.toFixed(1)} mm thick may break when hit. Auto uses ${t.toFixed(1)} mm.`; }
  }
  const skidMode=!!(SK&&SK.skidMode);
  const tabHoleCountUI=skidMode ? SK.lays.R.holes.filter(h=>h.onFace).length : (tabOn ? tabMountPositionsFor(P,(P.mountPositions||[]),...mountTabSpan(P)).length : 0);
  const tabEdge=P.wallPosition==='outboard'?'outboard':'inboard';
  const fitHitsTab=tabOn && (()=>{ for(const [a,b] of (inboardLands(P,P.sliderWidth)||{}).tabs||[mountTabSpan(P)]) for(let x=a;x<=b;x+=1){ const f=bodyFootprintAt(P,x,P.sliderWidth); if(tabEdge==='inboard'?f[0]>0.05:f[1]<P.sliderWidth-0.05) return true; } return false; })();

  // v0.3.0: reinforcement / rim notes and the thin-body tab warning
  const v3Notes=[].concat((built.reinf&&built.reinf.notes)||[],(built.endReinf&&built.endReinf.notes)||[],(built.rimInfo&&built.rimInfo.notes)||[])
    .filter(t=>!/^End tab without an end wall/.test(t));
  let thinTabWarn=false;
  if(tabOn && P.tabReinfMode==='off'){
    let mxT=0; const [ta0,tb0]=mountTabSpan(P);
    for(let x=ta0;x<=tb0+1e-6;x+=Math.max(1,(tb0-ta0)/20)) mxT=Math.max(mxT,taperedRailThicknessAt(P,clamp(x,0,P.sliderLength),0,P.sliderWidth));
    thinTabWarn=!!P.flatBody||mxT<=5;
  }
  let n="", cls="";
  if(bossWall!=null && bossWall<1.2){
    cls="bad";
    n=`Boss wall is only ${bossWall.toFixed(1)} mm around the ${P.insertMode?"insert bore":"mounting hole"}, raise Boss diameter or shrink the hole before this cracks out.`;
  } else if(lines<3){
    cls="bad";
    n=`The ${needsTube?"rail":"plate"} is only ${minSection.toFixed(1)} mm at its thinnest, too thin for a load-bearing slider. Thicken it.`;
  } else if(integratedOn && !intBoltSpecsUI.length){
    cls="bad";
    n=`Through-body frame mount is selected but there are no frame bolt positions, add at least one bolt.`;
  } else if(railRep.n && P.sliderLength<railPatternMinLength(P)-1e-6){
    cls="bad";
    n=`Frame hardware pattern needs ${railPatternMinLength(P).toFixed(1)}mm of slider and this one is ${P.sliderLength.toFixed(0)}mm, the group can't fit at any position. Lengthen the slider, or switch Holes used to a smaller set.`;
  } else if(railRep.issues.length){
    cls="warn";
    n=`Frame hardware pattern: ${railRep.issues[0]}${railRep.issues.length>1?`, plus ${railRep.issues.length-1} more hole${railRep.issues.length>2?"s":""}`:""}. A pattern hole is never moved to make it fit, so give the part the material it needs (Inboard thickness, tab span, pad boost) or pick a smaller hole set.`;
  } else if(intBadBolt&&!railRep.n){
    cls="warn";
    n=`Frame bolt at x=${intBadBolt.mx.toFixed(0)}mm only has ${intBadBolt.localH.toFixed(1)}mm of frame-side material for a ${(intBadBolt.r*2).toFixed(1)}mm bore at ${intBadBolt.want.toFixed(1)}mm high${intBadBolt.custom?" (this bolt's own height)":" (the default height)"}, the bore was pulled down/clamped. Raise Mount pad boost or Inboard thickness, or lower ${intBadBolt.custom?"that bolt's height":"Bolt height"}.`;
  } else if(integratedOn && P.intHeadDia>P.intBoltDia && P.intSeatWall>=P.sliderWidth-0.5){
    cls="warn";
    n=`Seat wall thickness (${P.intSeatWall.toFixed(1)}mm) is as wide as the slider itself, the head pocket never opens. Reduce Seat wall thickness.`;
  } else if(fitHitsBolt){
    cls="warn";
    n=`A body fitment cut removes the frame-side edge at a frame bolt (x=${fitHitsBolt.mx.toFixed(0)}mm), the bolt no longer bears on the frame rail there. Move the cut or the bolt.`;
  } else if(fitHitsTab){
    cls="warn";
    n=`A through fitment cut on the ${P.wallPosition==='outboard'?'outboard':'inboard'} edge overlaps the standoff frame-mount tab, which still attaches at the original edge line, the tab will float there. Use a relief cut or shorten the tab.`;
  } else if(strapHitsBolt){
    cls="warn";
    n=`A battery strap slot overlaps a frame bolt, move the straps (Strap offset/spacing) or the bolt positions so the slot doesn't cut into the bolt shoulder.`;
  } else if(rimGap){
    cls="warn"; n=rimGap;
  } else if(!P.bodyMountHolesEnabled && !tabOn && !integratedOn){
    cls="warn";
    n=`Body mount holes are off and no frame-mount tab is enabled, this slider has no way to bolt to the frame yet.`;
  } else if(endCutFeather){
    cls="warn";
    n=`${endCutFeather.end} tip height (${endCutFeather.raw.toFixed(1)}mm) is below the ${endCutFeather.min.toFixed(1)}mm set by Thinnest end tip, raised automatically, since a thinner tip prints as a feather edge.`;
  } else if(endCutUnderTab){
    cls="warn";
    n=`The ${endCutUnderTab} end cut leaves under ${Math.max(1.5,(P.nozzle||0.6)*2.5).toFixed(1)}mm of body for the frame-mount tab to bond to inside the tab's span, the tab follows the cut down, but there's little holding it there. Shorten the tab (custom span) or reduce the cut angle.`;
  } else if(removedPresetNote){
    cls="warn";
    n="This design used a frame-hardware preset that has been removed. Hole positions came from that preset and were reset to the editable lists. Check the holes before printing.";
  } else if(thinTabWarn){
    cls="warn";
    n="Unreinforced tab on a thin body: the joint is a single butt joint. Turn on Tab reinforcement (Auto).";
  } else if(P.endTabOn && !P.endWallOn){
    cls="warn";
    n="End tab without an end wall: only the plate holds it. Turn on Add end wall.";
  } else if(lipWarn){
    cls="warn"; n=lipWarn;
  } else if(P.bodyMountHolesEnabled && !P.mountPositions.length){
    cls="warn";
    n=`Body mount holes are on but there are no mounting points, the body is building holeless. Add a point, or switch Body mount holes off.`;
  } else if(tabOn && tabHoleCountUI===0){
    if(skidMode){ cls="bad"; n=`Match skid: the skid's rail face has no holes on it, turn a rail/link bolt on (Skid tab), or add rail-side holes.`; }
    else {
    cls="warn";
    n=`Frame-mount tab has no holes, add tab mounting points, or body mounting points inside the tab's span.`; }
  } else if(P.mountAxis==="u" && P.bracketEnabled){
    cls="warn";
    n=`Horizontal mount axis skips frame L-brackets, the bolt already points straight at the frame rail, so none are added.`;
  } else if(tabHoleOOR&&!railRep.n&&!skidMode){
    cls="bad";
    n=`Frame-mount tab hole inset (${P.mountTabHoleInset.toFixed(1)}mm) plus hole radius doesn't fit inside a ${P.mountTabWidth.toFixed(1)}mm tab reach, shrink the inset or widen the tab.`;
  } else if(tabOn && tabLines<3){
    cls="bad";
    n=`Frame-mount tab is only ${P.mountTabThickness.toFixed(1)} mm thick, too thin to hold its own bolt. Thicken the tab.`;
  } else if(tabOn && tabLines<4){
    cls="warn";
    n=`Frame-mount tab is ${P.mountTabThickness.toFixed(1)} mm thick, on the thin side for a load-bearing bracket.`;
  } else if(tabDisconnected){
    cls="warn";
    n=`Tab vertical drop (${P.mountTabDropZ.toFixed(1)}mm) is enough to separate the frame-mount tab from the slider body, turn on Bridge drop gap to keep it one printed part, or rely on the frame rail itself to join them once bolted.`;
  } else if(tabTiltClamped){
    cls="warn";
    n=`Frame-mount tab edge tilt is steep enough to pinch the tab's vertical reach, softened automatically to keep a safe minimum. Dial back Attach/Free edge tilt for the full requested angle.`;
  } else if(tabCbClamped&&!skidMode){
    cls="warn";
    n=`Tab counterbore depth (${P.tabCounterboreDepth.toFixed(1)}mm) is deeper than the frame-mount tab's own material (${tabThickForClamp.toFixed(1)}mm thick) can take with a safe wall left below it, clamped automatically at the tab's holes. Shrink Tab counterbore depth or thicken the tab to get the full requested depth there.`;
  } else if(!mRep.ok){
    cls="warn";
    n=`This combination builds a mesh with ${mRep.unpaired} unpaired edge${mRep.unpaired===1?"":"s"}, not fully watertight. Most slicers repair this automatically, but if yours complains, nudge the frame-mount tab's hole inset (or turn off Attach/Free edge tilt) and it should close up.`;
  } else if(cbOn && cbClamped){
    cls="warn";
    n=`Counterbore depth (${P.counterboreDepth.toFixed(1)}mm) is deeper than the local material can take with a safe wall left below it, clamped automatically at each hole that's too thin. Shrink Counterbore depth or thicken the material there to get the full requested depth.`;
  } else if(edgeWarn){ // last: it is advice, and never hides a part that can't be bolted on or printed
    cls="warn"; n=edgeWarn;
  } else {
    // v0.31.0 (Unslop D1): one summary shape, "a · b · c".
    const fitN=fitCutsFor(P,P.sliderWidth).length-(P._twoAngle?P._twoAngle.cuts:0);
    n=dockNote([
      "Tapered Boat Rail", `${P.refMode} fit`,
      P.bodyMountHolesEnabled?`${built.mounts.length} body mount${built.mounts.length===1?'':'s'}`:'no body mount holes',
      `thinnest ${thinnest.toFixed(1)} mm`,
      P.taperOrientation==='toward'?'taper toward rocks':null,
      skidMode?`Match-skid tab, ${tabHoleCountUI} hole${tabHoleCountUI===1?'':'s'} per side${SK.same?'':', left and right differ'}`:null,
      (tabOn&&!skidMode)?`frame-mount tab, ${P.wallPosition==='outboard'?'outboard':'inboard'} edge${P.tabMountStyle==='boss'?', boss cylinders':''}${P.mountTabDropZ>0?`, dropped ${P.mountTabDropZ.toFixed(1)} mm${P.mountTabBridgeGap&&P.mountTabDropZ>overlapBody?' with bridge':''}`:''}`:null,
      integratedOn?`through-body mount, ${intBoltSpecsUI.length} bolt${intBoltSpecsUI.length===1?'':'s'}${(P.intBoreStyle!=='plain'&&P.intHeadDia>P.intBoltDia)?', recessed heads':''}`:null,
      railRep.n?`${railPatternOf(P).name} pattern, ${railRep.n} fixed hole${railRep.n===1?'':'s'}`:null,
      P.strapSlotsEnabled?`${strapSpecsUI.length} strap slot${strapSpecsUI.length===1?'':'s'}${P.strapSlotSide==='L'?' (left slider)':P.strapSlotSide==='R'?' (right slider)':''}`:null,
      P._twoAngle?`two-angle edge ${P.edgeAngleRear}° / ${(Math.atan(P._twoAngle.front)*180/Math.PI).toFixed(1).replace(/\.0$/,'')}°`:null,
      fitN?`${fitN} fitment cut${fitN===1?'':'s'}`:null
    ]);
    const v3=v3Info(P,built,v3Notes); if(v3) n+="."+v3;
  }
  $("note").className=cls; $("note").textContent=n;
}

/* v0.3.5: turn a world-frame part over (z -> top - z), keeping it outward-facing */
function flipWorldZ(pos){
  let zMax=-Infinity; for(let i=2;i<pos.length;i+=3) if(pos[i]>zMax) zMax=pos[i];
  const out=new Float32Array(pos.length);
  for(let i=0;i<pos.length;i+=9){
    // swap two corners so the mirrored triangle still faces outward
    const a=[pos[i],pos[i+1],zMax-pos[i+2]], b=[pos[i+3],pos[i+4],zMax-pos[i+5]], c=[pos[i+6],pos[i+7],zMax-pos[i+8]];
    out.set(a,i); out.set(c,i+3); out.set(b,i+6);
  }
  return out;
}
/* v0.3.4 smoothness of the rock face: its lowest line along the slider
   (deepest point across the width at each x, i.e. the most thickness), read
   straight off the closed-form thickness field -- no mesh. Tips and end cuts
   are excluded. slope: steepest, in degrees; radius: tightest curve, mm;
   saddle: how far the line comes back up between the first and last bolt. */
let lastSmooth=null;
function smoothnessOf(P){
  if(!P||!(P.sliderLength>4)) return null;
  const L=P.sliderLength, uMax=P.sliderWidth, nu=24, h=1;
  const depth=x=>{ let m=-Infinity; for(let i=0;i<=nu;i++) m=Math.max(m,taperedRailThicknessAt(P,clamp(x,0,L),uMax*i/nu,uMax)); return m; };
  let a=Math.max(3,h), b=Math.min(L-3,L-h);
  if(P.endShapeEnabled){ const rf=endCutReachFor(P,'front'), rr=endCutReachFor(P,'rear'); if(rf>0) a=Math.max(a,rf+(+P.endCutSoft||0)); if(rr>0) b=Math.min(b,L-rr-(+P.endCutSoft||0)); }
  if(!(b>a+2)) return null;
  let slope=0, kap=0; const n=Math.max(20,Math.ceil((b-a)/0.5));
  const xs=[], ds=[];
  for(let i=0;i<=n;i++){ const x=a+(b-a)*i/n, d0=depth(x-h), d1=depth(x), d2=depth(x+h); xs.push(x); ds.push(d1);
    const s1=(d2-d0)/(2*h), s2=(d2-2*d1+d0)/(h*h);
    slope=Math.max(slope,Math.abs(s1)); kap=Math.max(kap,Math.abs(s2)/Math.pow(1+s1*s1,1.5)); }
  let saddle=0;
  if(P.frameMountStyle==="integrated"){
    const bx=integratedMountPositions(P);
    if(bx.length>1){ const lo=bx[0], hi=bx[bx.length-1]; let pk=-Infinity;
      for(let i=0;i<xs.length;i++){ if(xs[i]<lo||xs[i]>hi) continue; pk=Math.max(pk,ds[i]); }
      // the line between the bolts comes back up (less depth) below the bolts' own depth
      let lowMid=Infinity; for(let i=0;i<xs.length;i++){ if(xs[i]<=lo||xs[i]>=hi) continue; lowMid=Math.min(lowMid,ds[i]); }
      const edge=Math.min(depth(lo),depth(hi)); if(isFinite(lowMid)) saddle=Math.max(0,edge-lowMid); }
  }
  return { slope:Math.atan(slope)*180/Math.PI, radius:kap>1e-9?1/kap:Infinity, saddle };
}
/* v0.3.4 Fit taper to bolts: one hump and no pad. Puts the taper's peak at the
   middle of the through-body bolts and makes it just thick enough for every
   bolt's wall (Bolt height + bolt radius + 0.8, plus 0.5 to spare), then sets
   Mount pad boost to 0. Ordinary control values, with one level of Undo. */
let fitTaperUndo=null;
function fitTaperToBolts(){
  const lb=lastBuilt; if(!lb) return;
  const P=Object.assign({},lb.P), uMax=P.sliderWidth, L=P.sliderLength;
  if(P.frameMountStyle!=="integrated"){ $("fitTaperMsg").textContent="Only for Through-body."; return; }
  if(P.flatBody){ $("fitTaperMsg").textContent="Not for a Flat slider: its thickness is one number."; return; }
  const specs=integratedBoltSpecs(P,uMax); if(!specs.length){ $("fitTaperMsg").textContent="No frame bolts."; return; }
  const prev={taperPeakPosition:$("taperPeakPosition").value,thicknessPeak:$("thicknessPeak").value,thicknessInboard:$("thicknessInboard").value,intPadBoost:$("intPadBoost").value};
  const mean=specs.reduce((s,b)=>s+b.mx,0)/specs.length;
  const pos=clamp(Math.round((mean/L)/0.05)*0.05,0,1);
  const Q=Object.assign({},P,{taperPeakPosition:pos,intPadBoost:0});
  const need=b=>Math.max(b.want+b.r+0.8+0.5,2*b.r+1.6+0.5);
  let Ti=Math.max(4,+P.thicknessInboard||4);
  for(let it=0;it<40;it++){
    Q.thicknessInboard=Ti; Q.thicknessPeak=clamp(Ti,4,24);
    let worst=0; for(const b of specs){ const have=taperedRailThicknessAt(Q,b.mx,b.uFrame,uMax); worst=Math.max(worst,need(b)-have); }
    if(worst<=1e-6) break;
    Ti+=worst;
  }
  Ti=clamp(Math.ceil(Ti*2)/2,4,40);
  $("taperPeakPosition").value=pos; $("thicknessInboard").value=Ti; $("thicknessPeak").value=clamp(Ti,4,24); $("intPadBoost").value=0;
  fitTaperUndo=prev; $("fitTaperUndo").disabled=false;
  $("fitTaperMsg").textContent=`Peak at ${(pos*100).toFixed(0)}% of the length, ${Ti.toFixed(1)} mm at the frame edge, no pad.`;
  update(); scheduleSaveHash();
}
$("fitTaperBolts").addEventListener("click",fitTaperToBolts);
$("fitTaperUndo").addEventListener("click",()=>{ if(!fitTaperUndo) return; for(const k in fitTaperUndo) $(k).value=fitTaperUndo[k]; fitTaperUndo=null; $("fitTaperUndo").disabled=true; $("fitTaperMsg").textContent="Undone."; update(); scheduleSaveHash(); });

/* info lines for the v0.3.0 features, appended to the default status line */
function v3Info(P,built,notes){
  const bits=[];
  if(P.flatBody&&!(endCutFront(P)&&endCutRear(P))) bits.push("Flat slider: the rock face is flat, so it won't ride up over a ledge. Use End shape or Rounded corners if the ends catch.");
  if(P.frameMountStyle==="integrated"&&(+P.intPadBoost>0)&&(P.intPadShape==="linear"||P.intPadShape==="step")) bits.push("Linear and Step pads leave a crease on the rock face. Use Long blend for a smooth slider.");
  if(P.lipEnabled&&P.lipDir==="down"){
    const tabUp=(P._sk&&P._sk.skidMode)||P.frameMountStyle==="skid"||(P.mountTabEnabled&&P.frameMountStyle!=="integrated");
    bits.push(tabUp?"Lip points down: the tab rises from the flat face, so print on the rail-side face.":"Lip points down: the STL is laid flat face down, so the lip prints pointing up.");
    if(+P.edgeChamfer>0&&P.lipEdge!=="inboard") bits.push("The rock-face chamfer is skipped on the lip's edge.");
  }
  const r=built.reinf;
  if(r&&(r.fillet||r.gussets)) bits.push(`Tab reinforcement: ${r.fillet?`fillet R${r.fillet.toFixed(1)}`:"no fillet"}, ${r.gussets} gusset${r.gussets===1?"":"s"}.`);
  for(const t of notes) bits.push(t);
  return bits.length?" "+bits.join(" "):"";
}

/* unit converter */
let cvBusy=false;
$("cvMM").addEventListener("input",()=>{ if(cvBusy)return; cvBusy=true; const v=+$("cvMM").value; $("cvIN").value=isFinite(v)?+(v/25.4).toFixed(4):""; cvBusy=false; });
$("cvIN").addEventListener("input",()=>{ if(cvBusy)return; cvBusy=true; const v=+$("cvIN").value; $("cvMM").value=isFinite(v)?+(v*25.4).toFixed(2):""; cvBusy=false; });

const FIELD_IDS=["chassisWidth","railSpacing","wheelbase","bodyWidth","bodyRockerHeight","frontOverhang","rearOverhang",
 "sliderLength","sliderWidth","groundClearanceGap","mountHoleDia","holeOffset","bodyMountHolesEnabled","mountStyle","mountAxis",
 "counterboreEnabled","counterboreScrewPreset","counterboreDiameter","counterboreDepth",
 "thicknessFront","thicknessRear","thicknessPeak","taperPeakPosition","taperSharpness","thicknessOutboard","thicknessInboard",
 "taperOrientation","taperSide","bossOD","insertMode","insertHoleDia",
 "bracketEnabled","bracketLeg","bracketThick","frameHoleDia",
 "mountTabEnabled","mountTabLengthMode","mountTabLength","mountTabOffsetX","mountTabWidth","mountTabThickness","mountTabAngle","mountTabHoleInset",
 "mountTabDropZ","mountTabBridgeGap","mountTabFlattenTop","mountTabFlattenBottom","mountTabTopTilt","mountTabBottomTilt",
 "tabMountStyle","tabCounterboreEnabled","tabCounterboreScrewPreset","tabCounterboreDiameter","tabCounterboreDepth",
 "wallPosition",
 "roundCornersEnabled","cornerRadiusBody","cornerRadiusTab",
 "cornerRadiusBodyTopFront","cornerRadiusBodyTopRear","cornerRadiusBodyBottomFront","cornerRadiusBodyBottomRear",
 "cornerRadiusTabTopFront","cornerRadiusTabTopRear","cornerRadiusTabBottomFront","cornerRadiusTabBottomRear",
 "lipEnabled","lipSide","lipEdge","lipDir","lipHeight","lipThickness","lipThicknessAuto","lipAutoClearHoles",
 "lipAngleMode","lipAngle","lipPivot","lipPivotX","lipHeightFront","lipHeightRear",
 "rockFaceExtra","shoulderWidth","contourFullness",
 "undersideShape","edgeSlope","sideAngle","ridgeRound","rampOn","rampSame","rampFront","rampRear",
 "pocketsOn","pocketSkin","pocketRib","pocketBorder","pocketCell","pocketInfill",
 "frameMountStyle","intFrameSide","intBoltDia","intHeadDia","intBoltHeight","intSeatWall","intPadBoost","intPadLength",
 "intPadShape","intPadBlend","intBoreStyle","intPadRamp","intPocketChamfer","taperCurve",
 "railPattern","railPatternSet","railPatternAnchorX","railPatternFlip","railPatternMargin",
 "railPatternAlign","railPatternBodyRise",
 "planCornerFrontInboard","planCornerFrontOutboard","planCornerRearInboard","planCornerRearOutboard",
 "strapSlotsEnabled","strapSlotSide","strapLayout","strapCount","strapSpacing","strapOffsetX","strapSlotLength","strapSlotWidth","strapSlotInset",
 "nozzle","chassisGeoEnabled",
 "endShapeEnabled","endMirror","endCutAngleFront","endCutTipFront","endCutAngleRear","endCutTipRear","endCutSoft",
 "flatBody","flatThickness","lipConstWall","edgeChamfer",
 "twoAngleOn","edgeAngleRear","edgeAngleFront","edgeBendAt",
 "endWallOn","endWallEnd","endWallThickness","endWallHeight",
 "endTabOn","endTabAuto","endTabWidth","endTabHeight","endTabThickness","endTabProtrude","endTabOffsetU","endTabHoleDia","endTabHoleHeight",
 "tabReinfMode","tabFilletOn","tabFilletRadius","tabGussetOn","tabGussetThickness","tabGussetHeight","tabGussetLength","tabGussetPitch","tabGussetEnds","tabEmbedDeep"];
/* Through-body bolts and strap slots run a solid-boolean pass that takes a
   few hundred ms, so slider drags are coalesced: at most one rebuild is
   queued at a time, and it always reads the latest control values. */
/* v0.40.0: what the pockets came to, under their switch */
function reliefPanel(P,built){
  const cells=built.cells||[];
  let t="Normal infill already leaves a slider mostly hollow, so pockets often add plastic instead of saving it.";
  if(P.pocketsOn&&!cells.length) t="No room for a pocket: the slider is too thin or too full of holes. Try a thinner skin or a smaller border.";
  else if(P.pocketsOn){
    const w=pocketWeight(cells,pocketNumbers(P).infill,printsFlatDown(P)), d=cells.map(c=>c.deep), a=Math.min(...d), b=Math.max(...d), cc=Math.abs(w.saved/1000), k=`${Math.round(w.even*100)} %`;
    t=`${cells.length} pocket${cells.length===1?"":"s"}, ${b-a<0.1?b.toFixed(1):a.toFixed(1)+" to "+b.toFixed(1)} mm deep. Estimate at ${Math.round(pocketNumbers(P).infill*100)} % infill: ${cc<0.05?"about the same plastic":`${cc.toFixed(1)} cm³ ${w.saved>0?"less":"more"} plastic per slider`}. They save above about ${k}. Your slicer has the exact figure.`;
  }
  $("pocketInfo").textContent=t;
}
let updTimer=null;
/* v0.39.0: while a handle is dragged (src/shell/handles.js) a slow build waits for a pause: until then the handle draws the
   outline of the design as read. setDrag(null, true) builds what is still waiting at once. */
let dragOutline=null;
function setDrag(fn,flush){ dragOutline=fn; if(!fn&&updTimer){ clearTimeout(updTimer); updTimer=null; if(flush) update(); } }
function requestUpdate(){
  if(dragOutline&&($("frameMountStyle").value==="integrated"||$("strapSlotsEnabled").checked||$("pocketsOn").checked||Link.copyOn())){
    clearTimeout(updTimer); updTimer=setTimeout(()=>{ updTimer=null; update(); },160);
    dragOutline(readP()); return;
  }
  if(updTimer) return;
  const P=readP();
  const heavy=(P.frameMountStyle==="integrated")||P.strapSlotsEnabled||P.pocketsOn;
  updTimer=setTimeout(()=>{ updTimer=null; update(); }, heavy?70:0);
}
// v0.36.0: the M3 counterbores follow the tab's thickness while they are still at its own depth (tabCbDepth, src/link/link.js)
$("mountTabThickness").addEventListener("input",()=>{ const t0=tabThkWas, t1=+$("mountTabThickness").value; if(t0===null||t0===t1) return; tabThkWas=t1;
  for(const [dep,dia] of [["skidTabCbDepth","skidTabCbDia"],["tabCounterboreDepth","tabCounterboreDiameter"]])
    if(+$(dia).value===6.2&&Math.abs(+$(dep).value-tabCbDepth(t0))<0.005) $(dep).value=tabCbDepth(t1);
  readLinkUI(); });
// v0.38.0: the flat run is the length less the ramps; typing it moves both ramps by the same amount
$("flatRun").addEventListener("input",()=>{ const v=+$("flatRun").value; if($("flatRun").value===""||!isFinite(v)) return;
  const L=+$("sliderLength").value, f=+$("rampFront").value, r=$("rampSame").checked?f:+$("rampRear").value, both=L-clamp(v,0,L-20);
  const nf=clamp((both+f-r)/2,10,both-10); // the same change at both ends, unless one is down to its 10 mm
  $("rampFront").value=+nf.toFixed(2); $("rampRear").value=+(both-nf).toFixed(2); requestUpdate(); scheduleSaveHash(); });
$("flatRun").addEventListener("change",requestUpdate);
$("rampSame").addEventListener("change",()=>{ $("rampRear").value=$("rampFront").value; });
FIELD_IDS.forEach(id=>{ $(id).addEventListener("input",requestUpdate); $(id).addEventListener("change",requestUpdate); });
$("exportPair").addEventListener("change",scheduleSaveHash); // v0.28.0 (E4): it only picks which file Download saves; nothing to rebuild

// Screw size preset fills in the three dependent fields it covers from
// SCREW_PRESETS -- "Custom" leaves whatever the user already dialed in
// alone. Runs before the FIELD_IDS-driven update() call above (both are
// bound to the same "change" event; DOM listeners fire in the order they
// were added, and this one was added first).
$("counterboreScrewPreset").addEventListener("change",()=>{
  const key=$("counterboreScrewPreset").value;
  const preset=SCREW_PRESETS[key];
  if(preset){
    $("mountHoleDia").value=preset.mountHoleDia;
    $("counterboreDiameter").value=preset.counterboreDiameter;
    $("counterboreDepth").value=preset.counterboreDepth;
  }
});
// Tab's own screw preset -- fills the TAB's own counterbore diameter/depth
// fields (not the body's), sharing only the mounting-hole diameter with the
// body preset above, since the two locations can otherwise use different
// screw sizes.
$("tabCounterboreScrewPreset").addEventListener("change",()=>{
  const key=$("tabCounterboreScrewPreset").value;
  const preset=SCREW_PRESETS[key];
  if(preset){
    $("mountHoleDia").value=preset.mountHoleDia;
    $("tabCounterboreDiameter").value=preset.counterboreDiameter;
    $("tabCounterboreDepth").value=key==="m3"?tabCbDepth(+$("mountTabThickness").value,preset.counterboreDepth):preset.counterboreDepth; // v0.36.0
  }
});

{ const ps=$("exportPose"); if(ps){ ps.value=Shell.sliderPose(); ps.addEventListener("change",()=>{ Shell.sliderPose(ps.value); }); } } // v0.17.0: the files' pose on the bed (this browser only)
/* v0.25.0 (D2/D3): with Export pair off, a set whose sliders differ (strap slots or lip on one side) saves both files */
$("dl").addEventListener("click",()=>{ if(!lastSingle) return; if($("exportPair").checked) return Shell.exportPart("sliderPair");
  const lb=lastBuilt, why=lb&&(lb.strapSide?`strap slots on the ${lb.strapSide==="L"?"left":"right"} only`:lb.lipSideOnly?`lip on the ${lb.lipSideOnly==="L"?"left":"right"} only`:"");
  if(!why) return Shell.exportPart("sliderR");
  Shell.exportPart("sliderL"); Shell.exportPart("sliderR");
  const si=$("strapSideInfo"), msg=`The sliders differ (${why}), so both files were saved.`; if(si){ si.hidden=false; si.textContent=msg; } else console.info(msg); });

$("reset").addEventListener("click",()=>{
  const d={chassisWidth:70,railSpacing:56,wheelbase:313,bodyWidth:150,bodyRockerHeight:45,frontOverhang:40,rearOverhang:40,
    sliderLength:230,sliderWidth:38,groundClearanceGap:8,mountHoleDia:3.3,holeOffset:12, /* combined app: Reset = the fresh page (was 10) */
    thicknessFront:4,thicknessRear:4,thicknessPeak:11,taperPeakPosition:0.5,taperSharpness:0.5,thicknessOutboard:4,thicknessInboard:14,
    bossOD:12,insertHoleDia:"4.0",bracketLeg:14,bracketThick:4,frameHoleDia:3.3,
    counterboreDiameter:6.2,counterboreDepth:3.4,
    tabCounterboreDiameter:6.2,tabCounterboreDepth:2,
    mountTabLength:150,mountTabOffsetX:0,mountTabWidth:16,mountTabThickness:5,mountTabAngle:90,mountTabHoleInset:6,mountTabDropZ:0,
    mountTabTopTilt:0,mountTabBottomTilt:0,
    cornerRadiusBody:3,cornerRadiusTab:3,lipHeight:5,lipThickness:2,
    lipAngleMode:"angle",lipAngle:0,lipPivot:"center",lipPivotX:115,lipHeightFront:5,lipHeightRear:5,
    nozzle:"0.6",mountStyle:"boss",mountAxis:"v",wallPosition:"inboard",taperOrientation:"away",counterboreScrewPreset:"custom",
    tabMountStyle:"through",tabCounterboreScrewPreset:"custom",lipSide:"both",lipEdge:"outboard",
    rockFaceExtra:0,shoulderWidth:0,contourFullness:0,
    undersideShape:"curved",edgeSlope:8,sideAngle:17,ridgeRound:6,rampFront:75,rampRear:75,
    pocketSkin:3,pocketRib:2.4,pocketBorder:6,pocketCell:30,pocketInfill:15,
    endCutAngleFront:0,endCutTipFront:2,endCutAngleRear:0,endCutTipRear:2,endCutSoft:3,
    frameMountStyle:"tab",intFrameSide:"inboard",intBoltDia:3.3,intHeadDia:6.2,intBoltHeight:6,intSeatWall:4,intPadBoost:4,intPadLength:30,
    intPadShape:"smooth",intPadBlend:"merge",intPadRamp:"auto",intPocketChamfer:0,taperCurve:"std",lipDir:"up",
    planCornerFrontInboard:0,planCornerFrontOutboard:0,planCornerRearInboard:0,planCornerRearOutboard:0,
    strapSlotSide:"both",strapLayout:"pair",strapCount:1,strapSpacing:60,strapOffsetX:0,strapSlotLength:22,strapSlotWidth:3,strapSlotInset:3.5,
    edgeAngleRear:2.7,edgeAngleFront:7.1,edgeBendAt:51,
    flatThickness:3.5,edgeChamfer:1.5,endWallEnd:"rear",endWallThickness:2.5,endWallHeight:"",
    endTabWidth:9,endTabHeight:14.5,endTabThickness:5,endTabProtrude:2,endTabOffsetU:20,endTabHoleDia:3.3,endTabHoleHeight:10,
    tabReinfMode:"off",tabFilletRadius:2,tabGussetThickness:2.4,tabGussetHeight:10,tabGussetLength:10,tabGussetPitch:30};
  if(slOldM3()) for(const k of ["mountHoleDia","intBoltDia","frameHoleDia","endTabHoleDia","tabCounterboreDepth"]) d[k]=SL_OLD_M3[k];
  if(slOldUnder()) Object.assign(d,SL_OLD_UNDER);
  for(const k in d) if($(k)) $(k).value=d[k];
  for(const id of ["twoAngleOn","lipThicknessAuto","endTabAuto","flatBody","lipConstWall","endWallOn","endTabOn","rampOn","pocketsOn"]) $(id).checked=false;
  for(const id of ["rampSame","tabFilletOn","tabGussetOn","tabGussetEnds","tabEmbedDeep"]) $(id).checked=true;
  removedPresetNote=false;
  $("insertMode").checked=false; $("exportPair").checked=true;
  $("bodyMountHolesEnabled").checked=false;
  $("chassisGeoEnabled").checked=false;
  $("endShapeEnabled").checked=false; $("endMirror").checked=true;
  $("bracketEnabled").checked=false;
  $("mountTabEnabled").checked=true; $("mountTabLengthMode").value="full";
  $("mountTabBridgeGap").checked=false;
  $("mountTabFlattenTop").checked=false; $("mountTabFlattenBottom").checked=false;
  $("counterboreEnabled").checked=false; $("tabCounterboreEnabled").checked=false;
  $("roundCornersEnabled").checked=true;
  for(const id of ["cornerRadiusBodyTopFront","cornerRadiusBodyTopRear","cornerRadiusBodyBottomFront","cornerRadiusBodyBottomRear",
    "cornerRadiusTabTopFront","cornerRadiusTabTopRear","cornerRadiusTabBottomFront","cornerRadiusTabBottomRear"]) $(id).value="";
  $("lipEnabled").checked=false; $("lipAutoClearHoles").checked=false;
  lipCutoutZones=[]; renderLipZoneList();
  $("vehiclePreset").value=2; $("quickBuild").value="";
  setRefMode("chassis");
  mountPositions=[48,99,150]; renderMountList(); // combined app: Reset = the fresh page (was 4 even-spaced)
  tabMountPositions=[]; renderTabMountList();
  $("strapSlotsEnabled").checked=false;
  intMountPositions=[50,180]; renderIntMountList();
  fitCuts=[]; renderFitCutList();
  /* combined app: with a skid in the set a fresh slider matches it (D5) */
  if(Link.linked()){ $("frameMountStyle").value="skid"; Link.resetPlacement(); Link.st.bottomZ="auto"; applyLinkState(Link.getState()); }
  Shell.viewport.resetView("slider"); update(); scheduleSaveHash();
});

/* Basic / Advanced — display filter only, same convention as insert-designer */
let basicMode=false;
function setMode(basic){
  basicMode=basic;
  document.querySelectorAll(".sl-scope").forEach(el=>el.classList.toggle("basic-mode",basic));
  $("modeBasicBtn").classList.toggle("active",basic);
  $("modeAdvBtn").classList.toggle("active",!basic);
}
/* ---- collapsible sections -------------------------------------------
   Purely a display state: collapsing never changes a value or the build.
   Nothing auto-collapses on a value change (a panel that reorganises
   itself under the cursor is worse than a long one) -- the only automatic
   move is expanding a section when its own master checkbox is switched
   ON, since the user just asked for those controls. */
function setSectionCollapsed(fs,collapsed){
  if(!fs) return;
  fs.classList.toggle("collapsed",!!collapsed);
  const b=fs.querySelector(".secbtn");
  if(b) b.setAttribute("aria-expanded",collapsed?"false":"true");
}
// v0.5.2: Expand all / Collapse all, as on the Skid and Bumper tabs (the open sections are view state: saved, not an edit)
for(const [id,c] of [["expandAll",false],["collapseAll",true]]) $(id).addEventListener("click",()=>{
  document.querySelectorAll("#sl-pbody fieldset.sec").forEach(fs=>setSectionCollapsed(fs,c));
  if(typeof Shell!=="undefined"&&Shell.persistQuiet) Shell.persistQuiet(); });
for(const b of document.querySelectorAll("#sl-pbody .secbtn")){
  b.addEventListener("click",()=>{
    const fs=b.closest("fieldset");
    setSectionCollapsed(fs,!fs.classList.contains("collapsed"));
    scheduleSaveHash();
  });
}
for(const pair of [["chassisGeoEnabled","secChassis"],["lipEnabled","secLip"],
                   ["strapSlotsEnabled","secStraps"],["mountTabEnabled","secTab"],
                   ["roundCornersEnabled","secCorners"],["endShapeEnabled","secEndShape"]]){
  $(pair[0]).addEventListener("change",()=>{ if($(pair[0]).checked) setSectionCollapsed($(pair[1]),false); });
}
/* Collapsed headers carry a one-line summary of what's inside, so closing
   a section never hides state -- only the controls that change it. */
function updateSectionSummaries(P,ctx){
  const set=(id,txt)=>{ const el=$(id).querySelector(".secsum"); if(el) el.textContent=txt; };
  set("secChassis",`${P.refMode} fit · ${P.refMode==="body"?P.bodyWidth:P.chassisWidth} mm`+($("chassisGeoEnabled").checked?"":" · locked"));
  set("secPlacement",`${P.sliderLength}×${P.sliderWidth} mm · `+(P.bodyMountHolesEnabled&&mountPositions.length?`${mountPositions.length} mount${mountPositions.length===1?"":"s"}`:"no body holes"));
  const ecF=endCutFront(P), ecR=endCutRear(P);
  set("secEndShape",(ecF||ecR)?`${ecF?ecF.angle+"\u00b0 front":""}${ecF&&ecR?" \u00b7 ":""}${ecR?ecR.angle+"\u00b0 rear":""}`:"off");
  set("secRockFace",(flatSidedOn(P)?`flat-sided · ${P.sideAngle}°`:(P.edgeSlope||rampsOn(P))&&!P.flatBody?[P.edgeSlope?`edge slope ${P.edgeSlope}°`:null,rampsOn(P)?`flat run ${rampLengths(P).run.toFixed(0)} mm`:null,(P.rockFaceExtra||P.shoulderWidth||P.contourFullness)?`+${P.rockFaceExtra} / ${P.shoulderWidth} / ${P.contourFullness}`:null].filter(Boolean).join(" · "):(P.rockFaceExtra||P.shoulderWidth||P.contourFullness)?`+${P.rockFaceExtra} / ${P.shoulderWidth} / ${P.contourFullness}`:"default"));
  set("secFrameMount",ctx.integratedOn?`through-body · ${integratedBoltSpecs(P,P.sliderWidth).length} bolt${integratedBoltSpecs(P,P.sliderWidth).length===1?"":"s"}`:"standoff tab");
  {
    const pe=railPatternEntries(P), pat=railPatternOf(P);
    set("secRailPattern",pe.length?`${pat.name} · ${pe.length} hole${pe.length===1?"":"s"}`:"off (holes edited by hand)");
  }
  set("secShapeDetail",`${P.thicknessFront} – ${P.thicknessPeak} – ${P.thicknessRear} mm`);
  set("secTab",ctx.tabOn?`${P.wallPosition} · ${P.mountTabWidth} mm reach`:"off");
  set("secCorners",P.roundCornersEnabled?`${P.cornerRadiusBody} mm body`:"off");
  {
    const ln=lipLine(P,P.sliderLength);
    set("secLip",!P.lipEnabled?"off"
      : ln.flat ? `${P.lipSide} · ${ln.front} mm`
      : `${P.lipSide} · ${ln.front.toFixed(1)}→${ln.rear.toFixed(1)} mm · ${ln.angle>0?"+":""}${ln.angle.toFixed(1)}°`);
  }
  set("secBodyType",(P.flatBody?`flat · ${P.flatThickness} mm`:"contoured")+(P.pocketsOn?" · pockets":""));
  {
    const bits=[]; if(P.endWallOn) bits.push(`end wall (${P.endWallEnd})`); if(P.endTabOn) bits.push("end tab"); if(P.edgeChamfer>0) bits.push(`${P.edgeChamfer} mm chamfer`); if(P.lipConstWall&&P.lipEnabled) bits.push("even lip");
    set("secRim",bits.length?bits.join(" · "):"off");
  }
  set("secFitment",P._twoAngle?`two-angle · ${P.edgeAngleRear}° / ${P.edgeAngleFront}°, bend at ${P._twoAngle.bend.toFixed(0)}`:fitCuts.length?`${fitCuts.length} cut${fitCuts.length===1?"":"s"}`:"none");
  set("secStraps",P.strapSlotsEnabled?`${P.strapCount} strap${P.strapCount===1?"":"s"} · ${P.strapLayout}${P.strapSlotSide==="L"?" · left only":P.strapSlotSide==="R"?" · right only":""}`:"off");
}
$("modeBasicBtn").addEventListener("click",()=>{setMode(true); scheduleSaveHash();});
$("modeAdvBtn").addEventListener("click",()=>{setMode(false); scheduleSaveHash();});

/* save/share as a URL hash */
const PERSIST_IDS=FIELD_IDS.concat(["exportPair"]);
const PERSIST_CHECKBOXES=new Set(["twoAngleOn","lipThicknessAuto","endTabAuto","pocketsOn","chassisGeoEnabled","endShapeEnabled","endMirror","insertMode","exportPair","bodyMountHolesEnabled","bracketEnabled","mountTabEnabled","mountTabBridgeGap","counterboreEnabled","tabCounterboreEnabled","mountTabFlattenTop","mountTabFlattenBottom","roundCornersEnabled","lipEnabled","lipAutoClearHoles","strapSlotsEnabled","railPatternFlip","flatBody","lipConstWall","endWallOn","endTabOn","tabFilletOn","tabGussetOn","tabGussetEnds","tabEmbedDeep","rampOn","rampSame"]);
function serializeConfig(){
  const o={}; for(const id of PERSIST_IDS){ const el=$(id); o[id]=PERSIST_CHECKBOXES.has(id)?el.checked:el.value; }
  o._mode=basicMode?"basic":"advanced"; o._ref=refMode; o._mounts=mountPositions; o._tabMounts=tabMountPositions;
  o._lipZones=lipCutoutZones; o._intMounts=intMountPositions; o._fitCuts=fitCuts; o._planView=planView;
  o._open=[...document.querySelectorAll("#sl-pbody fieldset")].filter(f=>!f.classList.contains("collapsed")).map(f=>f.id.replace(/^sl-/,""));
  return o;
}
/* v0.3.0 controls: a design saved before they existed has no such keys, and
   must read as "feature off" whatever the page currently shows */
const V3_DEFAULTS={flatBody:false,flatThickness:3.5,lipConstWall:false,edgeChamfer:0,
  endWallOn:false,endWallEnd:"rear",endWallThickness:2.5,endWallHeight:"",
  endTabOn:false,endTabWidth:9,endTabHeight:14.5,endTabThickness:5,endTabProtrude:2,endTabOffsetU:20,endTabHoleDia:3.2,endTabHoleHeight:10,
  tabReinfMode:"off",tabFilletOn:true,tabFilletRadius:2,tabGussetOn:true,tabGussetThickness:2.4,tabGussetHeight:10,tabGussetLength:10,
  tabGussetPitch:30,tabGussetEnds:true,tabEmbedDeep:true,
  /* v0.3.4 smooth through-body: absent from older links = today's shape */
  intPadRamp:"auto",intPocketChamfer:0,taperCurve:"std",
  /* v0.3.5 lip direction */
  lipDir:"up",
  /* v0.25.0 strap slots on one slider: absent = both */
  strapSlotSide:"both",
  /* v0.38.0 underside shaping: absent = the shape before it */
  undersideShape:"curved",edgeSlope:0,sideAngle:17,ridgeRound:6,rampOn:false,rampSame:true,rampFront:75,rampRear:75,
  /* v0.40.0 pockets: absent = none */
  pocketsOn:false,pocketSkin:3,pocketRib:2.4,pocketBorder:6,pocketCell:30,pocketInfill:15,
  /* v0.50.0 two-angle edge, sizes on Auto: absent = off */
  twoAngleOn:false,edgeAngleRear:2.7,edgeAngleFront:7.1,edgeBendAt:51,lipThicknessAuto:false,endTabAuto:false};
let removedPresetNote=false;
function applyConfig(o){
  for(const id of PERSIST_IDS){ if(!(id in o)) continue; const el=$(id); if(PERSIST_CHECKBOXES.has(id)) el.checked=!!o[id]; else el.value=o[id]; }
  for(const id in V3_DEFAULTS){ if(id in o) continue; const el=$(id); if(PERSIST_CHECKBOXES.has(id)) el.checked=!!V3_DEFAULTS[id]; else el.value=V3_DEFAULTS[id]; }
  // a design that used the removed frame-hardware preset: the preset's holes
  // are gone, so say so rather than silently changing the part
  removedPresetNote=!!((o.railPattern && !railPatternById(o.railPattern)) || o.tabBottomShape==='profile');
  // Migration for configs/URLs saved before tab-independent-through-bolt-
  // counterbore-and-spacing-spec.md: the tab's own Mount hole style and
  // counterbore controls used to be a single `wallBossCylinders` checkbox
  // and the same shared counterbore*/ fields the body uses. Seed the new
  // independent tab* fields from those old values so a pre-existing saved
  // build/URL reproduces identical geometry the first time it's opened
  // after upgrading -- only when the newer keys weren't already present
  // (i.e. this hash genuinely predates the feature).
  /* Taper side shipped after these configs were written, and its fresh-page
     default is the install orientation ('under'). A hash that predates it
     was drawn with the taper on top, so pin it there rather than silently
     re-orienting someone's saved build. */
  if(!("taperSide" in o)) $("taperSide").value="top";
  if(!("tabMountStyle" in o) && ("wallBossCylinders" in o)){
    $("tabMountStyle").value = o.wallBossCylinders ? "boss" : "through";
  }
  if(!("tabCounterboreEnabled" in o) && ("counterboreEnabled" in o)){
    $("tabCounterboreEnabled").checked = !!o.counterboreEnabled;
    if(o.counterboreDiameter!=null) $("tabCounterboreDiameter").value=o.counterboreDiameter;
    if(o.counterboreDepth!=null) $("tabCounterboreDepth").value=o.counterboreDepth;
    $("tabCounterboreScrewPreset").value = o.counterboreScrewPreset || "custom";
  }
  setMode(o._mode==="basic"); setRefMode(o._ref==="body"?"body":"chassis");
  if(Array.isArray(o._mounts)) mountPositions=o._mounts.map(Number);
  renderMountList();
  tabMountPositions=(Array.isArray(o._tabMounts)?o._tabMounts.map(m=>(m&&typeof m==="object")?{x:+m.x,h:(m.h==null?null:+m.h)}:Number(m)):[]);
  renderTabMountList();
  lipCutoutZones=(Array.isArray(o._lipZones)?o._lipZones.map(z=>({start:+z.start||0,end:+z.end||0,mode:z.mode==='lower'?'lower':'remove',height:+z.height||0})):[]);
  renderLipZoneList();
  if(Array.isArray(o._intMounts)) intMountPositions=o._intMounts.map(m=>(m&&typeof m==="object")?{x:+m.x,h:(m.h==null?null:+m.h)}:Number(m));
  renderIntMountList();
  fitCuts=Array.isArray(o._fitCuts)?o._fitCuts.map(c=>({edge:c.edge==='outboard'?'outboard':'inboard',shape:c.shape||'arc',type:c.type==='relief'?'relief':'through',start:+c.start||0,end:+c.end||0,depth:+c.depth||0,radius:+c.radius||0,reliefDepth:+c.reliefDepth||0})):[];
  renderFitCutList();
  planView=!!o._planView; refreshPlanLabel();
  if(Array.isArray(o._open)){
    const open=new Set(o._open);
    for(const fs of document.querySelectorAll("#sl-pbody fieldset")) setSectionCollapsed(fs,!open.has(fs.id.replace(/^sl-/,"")));
  }
}
/* the saved design with every v0.3.0 control that still holds its default left out, so a
   design made before they existed keeps the same set tag (and an untouched one hashes alike) */
function designState(){
  const o=serializeConfig();
  for(const id in V3_DEFAULTS) if(id in o && String(o[id])===String(V3_DEFAULTS[id])) delete o[id];
  delete o.pocketInfill; if(!o.pocketsOn) for(const id of ["pocketSkin","pocketRib","pocketBorder","pocketCell"]) delete o[id]; // v0.40.0: not in the part, so not in its tag
  if(!o.twoAngleOn) for(const id of ["edgeAngleRear","edgeAngleFront","edgeBendAt"]) delete o[id]; // v0.50.0: the same
  return o;
}
function getState(){ return serializeConfig(); } // exactly what the standalone app put in its #cfg= link
function applyState(o){ if(!o||typeof o!=="object") return false; try{ applyConfig(o); return true; }catch(e){ console.warn("Could not read the slider design:",e); return false; } }
function scheduleSaveHash(){ Shell.persistSoon(); }
$("saveLink").addEventListener("click",()=>Shell.copyLink($("saveLink"),"Copy link to this build"));
PERSIST_IDS.forEach(id=>{ $(id).addEventListener("input",scheduleSaveHash); $(id).addEventListener("change",scheduleSaveHash); });

/* qtip hover/focus tooltips */
(function(){
  const pop=$("qtipPop");
  function place(el){
    pop.style.left="0px"; pop.style.top="0px"; pop.classList.add("show");
    const r=el.getBoundingClientRect(), pr=pop.getBoundingClientRect();
    let x=r.left+r.width/2-pr.width/2; x=Math.max(8,Math.min(x,window.innerWidth-pr.width-8));
    let y=r.top-pr.height-8; if(y<8) y=r.bottom+8;
    pop.style.left=x+"px"; pop.style.top=y+"px";
  }
  function show(el){ pop.textContent=el.getAttribute("data-tip"); place(el); }
  function hide(){ pop.classList.remove("show"); }
  document.querySelectorAll("#sl-app .qtip").forEach(el=>{
    el.addEventListener("mouseenter",()=>show(el));
    el.addEventListener("mouseleave",hide);
    el.addEventListener("focus",()=>show(el));
    el.addEventListener("blur",hide);
    el.addEventListener("click",e=>e.preventDefault());
  });
})();

/* ============================================================
   COMBINED APP -- link controls (Placement on the skid, Match skid)
   The values live in the link half of the combined design link
   (Link.st), not in the slider's own saved object, so an old slider
   link still reads back exactly as it was written.
   ============================================================ */
const LINK_INPUTS={skidAtX:"num?",bodyTopZ:"num?",bottomZ:"numAuto",copySkidBottom:"chk",copyBlend:["copyBlend","num"],skidFlip:"chk",skidTabBoltDia:["boltDia","num"],skidTabCbore:["cbOn","chk"],
  skidTabScrew:["cbScrew","sel"],skidTabCbDia:["cbDia","num"],skidTabCbDepth:["cbDepth","num"],skidTabMargin:["margin","num"],
  skidWebRelief:["relief","num"],matchHoles:"chk",pitch:"num",pitchPivot:"sel",
  copyMode:"sel",copyRadius:"num",copyHug:"num",copyOutside:"sel", // v0.3.8 Smooth copy
  topZ:"num?",copyFloor:"chk"}; // v0.5.3 Top (Slider_Top_Height_Spec.md)
const linkKey=id=>Array.isArray(LINK_INPUTS[id])?LINK_INPUTS[id][0]:id;
const linkType=id=>Array.isArray(LINK_INPUTS[id])?LINK_INPUTS[id][1]:LINK_INPUTS[id];
function applyLinkState(st){
  for(const id in LINK_INPUTS){
    const el=$(id); if(!el) continue; const v=st[linkKey(id)], t=linkType(id);
    if(t==="chk") el.checked=!!v; else if(t==="num?"||t==="numAuto") el.value=(v===null||v===undefined||v===""||v==="auto")?"":v; else el.value=v;
  }
  syncHeightRange(); syncPitchUI(); syncCopyUI();
}
/* v0.3.8 Smooth copy: which copy controls show, the active preset, the readout line */
const COPY_PRESETS={close:{r:6,hug:100},smooth:{r:15,hug:100},ultra:{r:30,hug:40}};
function syncCopyUI(P){
  const st=Link.st, box=$("copyBox"); if(!box) return;
  const smooth=st.copyMode==="smooth";
  box.hidden=!Link.copyOn(); $("copyOff").hidden=!(st.copySkidBottom&&!Link.copyOn());
  $("copySmoothBox").hidden=!smooth;
  $("copyBlendRow").hidden=smooth&&st.copyOutside!=="own";
  document.querySelectorAll("#sl-copyPresets button").forEach(b=>{ const pr=COPY_PRESETS[b.dataset.preset]; b.classList.toggle("active",!!pr&&+st.copyRadius===pr.r&&+st.copyHug===pr.hug); });
  syncTopUI(P);
  const el=$("copyInfo"); if(!el||/Searching/.test(el.textContent)) return;
  const lb=P||(lastBuilt&&lastBuilt.P), cp=lb&&lb._copy, fT=v=>String(+(+v).toFixed(1));
  if(!st.copySkidBottom||!cp){ el.textContent=st.copySkidBottom?"The slider and the skid don't meet here: nothing to copy.":""; return; }
  if(cp.fallback){ el.innerHTML='<span class="warnTxt">The Smooth copy couldn\'t be solved here: built with the Exact copy.</span>'; return; }
  if(!cp.smooth){ el.textContent="Exact copy (older): the skid's corners are copied as they are."; return; }
  const tight=cp.gave||cp.reached<cp.radius-0.5, r=isFinite(cp.minR)?Math.min(cp.minR,cp.radius):cp.reached;
  el.innerHTML=`Smooth copy: bends ≥ R ${tight?`<span class="warnTxt">${fT(r)}</span> (asked ${fT(cp.radius)})`:fT(cp.radius)} · belly flush${cp.bellyGap>0.05?` to ${cp.bellyGap.toFixed(2)} mm`:""} · corner lift ${cp.cornerLift.toFixed(1)} mm · ${cp.inflections[0]<=1&&cp.inflections[1]<=1?"one smooth rise to each tip":`${cp.inflections.join(" / ")} bends in sign`}${cp.conflicts?` · <span class="warnTxt">bolts need more body at x ${cp.conflicts.map(v=>v.toFixed(0)).join("…")}</span>`:""}`;
}
/* v0.5.3 Top: the Top row works with the Smooth copy only; with it, Slider height is the bottom */
function syncTopUI(P){
  const st=Link.st, box=$("topBox"); if(!box) return;
  const smooth=!!(Link.copyOn()&&st.copyMode==="smooth"), tOn=smooth&&Link.topSet();
  const lbl=$("bottomZLbl"); if(lbl) lbl.textContent=smooth?"Bottom vs the skid":"Slider height";
  const why="Tick Copy the skid's bottom (Smooth) to set the top separately.";
  for(const id of ["topZ","topDown","topUp","topAuto","topLowest","copyFloor"]){ const el=$(id); if(!el) continue; if(el.dataset.title0===undefined) el.dataset.title0=el.title||""; el.disabled=!smooth; el.title=smooth?el.dataset.title0:why; }
  const lb=P||(lastBuilt&&lastBuilt.P), SK=lb&&lb._sk, hh=SK&&SK.plc.height;
  $("topZ").title=!smooth?"Only with Copy the skid's bottom set to Smooth.":""; $("topZ").placeholder=!smooth?"n/a":hh?`auto ${(SK.plc.bodyTopZ-hh.zLow).toFixed(1)}`:"auto";
  const keep=$("keepOnSkid"); if(keep) keep.hidden=!(smooth&&!Link.topSet()&&hh&&hh.want<-0.05);
  const low=$("copyLower"); if(low) low.closest(".listbtns").hidden=tOn; // lowering the bottom would break the floor
  const note=$("topShapeNote"); if(note) note.hidden=!tOn;
}
/* v0.3.7 Pitch: the range slider and the front-end lift are views of Link.st.pitch */
function syncPitchUI(){
  const r=$("pitchR"); if(r&&document.activeElement!==r) r.value=Math.max(+r.min,Math.min(+r.max,+Link.st.pitch||0));
  const fr=$("pitchFrontRise"), lb=lastBuilt, pl=lb&&lb.P._sk&&lb.P._sk.plc; if(!fr) return;
  fr.disabled=Link.st.pitchPivot==="front"; fr.title=fr.disabled?"The front end is the pivot: it doesn't move. Pick another Turn about point.":"";
  if(document.activeElement!==fr) fr.value=pl&&pl.pitch?+pl.rise.front.toFixed(2):"";
}
function syncHeightRange(){
  const v=Link.st.bottomZ, r=$("bottomZR"); if(!r) return;
  const h=lastBuilt&&lastBuilt.P._sk&&lastBuilt.P._sk.plc.height;
  r.value=(typeof v==="number"&&isFinite(v))?v:(h?h.want:0);
}
/* v0.5.3: setting the Top turns the floor on (decision 1); an older-rule bottom (null) becomes flush */
function topStarted(){
  Link.st.copyFloor=true; const c=$("copyFloor"); if(c) c.checked=true;
  if(Link.st.bottomZ===null||Link.st.bottomZ===""){ Link.st.bottomZ=0; $("bottomZ").value=0; $("bodyTopZ").value=""; Link.st.bodyTopZ=null; }
}
/* the lowest top the bolts / walls / floor allow, from a placement-only context (no solve) */
function lowestTop(){
  const lb=lastBuilt; if(!lb||!lb.P._sk) return null;
  const keep=Link.st.topZ, kf=Link.st.copyFloor; Link.st.topZ=0;
  if(keep===null) Link.st.copyFloor=true;
  let m=null; try{ const c=Link.context(Object.assign({},lb.P)); const t=c&&c.plc.height&&c.plc.height.top; if(t&&isFinite(t.min)) m=t.min; }catch(e){ m=null; }
  Link.st.topZ=keep; Link.st.copyFloor=kf; return m;
}
function readLinkUI(){
  const st=Link.st;
  for(const id in LINK_INPUTS){
    const el=$(id); if(!el) continue; const k=linkKey(id), t=linkType(id);
    if(t==="chk") st[k]=el.checked;
    else if(t==="num?") st[k]=(el.value===""||!isFinite(+el.value))?null:+el.value;
    // Slider height: a number, or "auto" when the box is cleared; an older link's null stays null until it's touched
    else if(t==="numAuto"){ if(el.value!==""&&isFinite(+el.value)) st[k]=+el.value; else if(st[k]!==null&&st[k]!=="auto") st[k]="auto"; }
    else if(t==="num"){ const v=parseFloat(el.value); if(isFinite(v)) st[k]=Math.min(+el.max||1e9,Math.max(+el.min||-1e9,v)); }
    else st[k]=el.value;
  }
}
function initLinkUI(){
  applyLinkState(Link.st);
  for(const id in LINK_INPUTS){
    const el=$(id); if(!el) continue;
    const ev=(el.type==="checkbox"||el.tagName==="SELECT")?"change":"input";
    el.addEventListener(ev,()=>{
      const hadTop=Link.topSet();
      // v0.3.5: the two heights are one setting stated two ways -- typing a flat-face
      // height (Advanced) clears Slider height, and the other way round
      if(id==="bodyTopZ"&&el.value!=="") $("bottomZ").value="";
      if(id==="bottomZ"&&el.value!=="") $("bodyTopZ").value="";
      readLinkUI();
      // the copy works from Slider height: an older link's null becomes Auto when it is switched on
      if(id==="copySkidBottom"&&el.checked&&(Link.st.bottomZ===null||Link.st.bottomZ==="")){ Link.st.bottomZ="auto"; $("bodyTopZ").value=""; Link.st.bodyTopZ=null; }
      // v0.3.8: ticking the copy gives the Smooth copy (an old link's Exact copy stays until it is switched)
      if(id==="copySkidBottom"&&el.checked){ Link.st.copyMode="smooth"; $("copyMode").value="smooth"; }
      if(id==="topZ"&&!hadTop&&Link.topSet()) topStarted();
      syncCopyUI(); syncHeightRange(); requestUpdate(); scheduleSaveHash(); });
  }
  const setBottom=v=>{ $("bottomZ").value=+(+v).toFixed(2); $("bodyTopZ").value=""; readLinkUI(); syncHeightRange(); update(); scheduleSaveHash(); };
  const curBottom=()=>{ const lb=lastBuilt, h=lb&&lb.P._sk&&lb.P._sk.plc.height;
    if(typeof Link.st.bottomZ==="number"&&isFinite(Link.st.bottomZ)) return Link.st.bottomZ;
    if(h) return h.want;
    const SK=lb&&lb.P._sk; if(!SK) return 0; return SK.plc.bodyTopZ-Link.sliderDepth(lb.P)-Link.lowestZ(SK.I); };
  $("bottomZR").addEventListener("input",()=>setBottom($("bottomZR").value));
  $("bottomDown").addEventListener("click",e=>setBottom(curBottom()-(e.shiftKey?0.1:0.5)));
  $("bottomUp").addEventListener("click",e=>setBottom(curBottom()+(e.shiftKey?0.1:0.5)));
  $("bottomFlush").addEventListener("click",()=>setBottom(0));
  /* v0.5.3 Top */
  const curTop=()=>{ if(Link.topSet()) return +Link.st.topZ; const lb=lastBuilt, SK=lb&&lb.P._sk, hh=SK&&SK.plc.height; return hh?SK.plc.bodyTopZ-hh.zLow:0; };
  const setTop=v=>{ const had=Link.topSet(); $("topZ").value=v===null?"":+(+v).toFixed(2); readLinkUI(); if(!had&&Link.topSet()) topStarted(); syncCopyUI(); update(); scheduleSaveHash(); };
  $("topDown").addEventListener("click",e=>setTop(curTop()-(e.shiftKey?0.1:0.5)));
  $("topUp").addEventListener("click",e=>setTop(curTop()+(e.shiftKey?0.1:0.5)));
  $("topAuto").addEventListener("click",()=>setTop(null));
  $("topLowest").addEventListener("click",()=>{ const m=lowestTop(); if(m!==null) setTop(Math.ceil(m*10-1e-6)/10); });
  $("keepOnSkid").addEventListener("click",()=>{ const t=curTop(); $("bottomZ").value=0; $("bodyTopZ").value=""; $("topZ").value=+t.toFixed(2); $("copyFloor").checked=true; readLinkUI(); syncCopyUI(); syncHeightRange(); update(); scheduleSaveHash(); });
  /* v0.3.8 Smooth copy presets and Lower until smooth (one level of Undo) */
  document.querySelectorAll("#sl-copyPresets button").forEach(b=>b.addEventListener("click",()=>{ const pr=COPY_PRESETS[b.dataset.preset]; if(!pr) return;
    $("copyRadius").value=pr.r; $("copyHug").value=pr.hug; readLinkUI(); syncCopyUI(); update(); scheduleSaveHash(); }));
  let lowerUndo=null;
  $("copyLower").addEventListener("click",()=>{
    const lb=lastBuilt, h=lb&&lb.P._sk&&lb.P._sk.plc.height, el=$("copyInfo");
    if(!h||!(lb.P._copy&&lb.P._copy.smooth)){ el.textContent="Needs the Smooth copy with the skid in the set."; return; }
    const prev={ st:Link.st.bottomZ, box:$("bottomZ").value, flat:$("bodyTopZ").value, stFlat:Link.st.bodyTopZ };
    el.textContent="Searching for the highest smooth Slider height…"; $("copyLower").disabled=true;
    setTimeout(()=>{
      let r=null; const keep=Link.st.bottomZ;
      try{ r=Link.lowerUntilSmooth(bz=>{ Link.st.bottomZ=bz; return readP(); },h.want); }catch(e){ r=null; }
      Link.st.bottomZ=keep; $("copyLower").disabled=false; el.textContent="";
      if(!r||r.bottomZ===null){ update(); el.innerHTML='<span class="warnTxt">No Slider height down to 8 mm below this one gives every bend the full radius: ease Round corners to instead.</span>'; return; }
      if(r.already){ update(); el.textContent=`Already smooth at this height (${r.bottomZ>=0?"+":""}${r.bottomZ}).`; return; }
      lowerUndo=prev; $("copyLowerUndo").disabled=false;
      setBottom(r.bottomZ);
    },30);
  });
  $("copyLowerUndo").addEventListener("click",()=>{ if(!lowerUndo) return; const u=lowerUndo; lowerUndo=null; $("copyLowerUndo").disabled=true;
    Link.st.bottomZ=u.st; Link.st.bodyTopZ=u.stFlat; $("bottomZ").value=u.box; $("bodyTopZ").value=u.flat; syncHeightRange(); update(); scheduleSaveHash(); });
  /* v0.3.6 Fit slider shape to skid (helper): writes ordinary control values, one level of Undo */
  let fitBottomUndo=null;
  $("fitBottom").addEventListener("click",()=>{
    const lb=lastBuilt, SK=lb&&lb.P._sk; if(!SK){ $("fitBottomMsg").textContent="Needs the skid in the set."; return; }
    if(lb.P.flatBody){ $("fitBottomMsg").textContent="Not for a Flat slider: use Copy the skid's bottom instead."; return; }
    const r=Link.fitSliderBottom(lb.P,SK); if(!r){ $("fitBottomMsg").textContent="Nothing to fit: the slider and the skid don't meet."; return; }
    if(!r.improved){ $("fitBottomMsg").textContent="Already as close as the taper controls allow."; return; }
    fitBottomUndo={}; for(const k in r.values) fitBottomUndo[k]=$(k).value;
    for(const k in r.values) $(k).value=r.values[k];
    $("fitBottomUndo").disabled=false; $("fitBottomMsg").textContent="Fitted: tips, peak and taper set so the bottom follows the skid.";
    update(); scheduleSaveHash();
  });
  $("fitBottomUndo").addEventListener("click",()=>{ if(!fitBottomUndo) return; for(const k in fitBottomUndo) $(k).value=fitBottomUndo[k]; fitBottomUndo=null; $("fitBottomUndo").disabled=true; $("fitBottomMsg").textContent="Undone."; update(); scheduleSaveHash(); });
  $("bottomTop").addEventListener("click",()=>{
    const lb=lastBuilt, SK=lb&&lb.P._sk; if(!SK) return;
    let zTop=-Infinity; [SK.I.plus,SK.I.minus].forEach(ri=>ri.contacts.forEach(c=>c.forEach(p=>{ zTop=Math.max(zTop,p[1]); })));
    // the flat face is the slider's top: put it level with the top of the skid's rail face
    setBottom(zTop-Link.sliderDepth(lb.P)-Link.lowestZ(SK.I));
  });
  $("skidTabScrew").addEventListener("change",()=>{
    const pr=SCREW_PRESETS[$("skidTabScrew").value];
    if(pr){ $("skidTabBoltDia").value=pr.mountHoleDia; $("skidTabCbDia").value=pr.counterboreDiameter; $("skidTabCbDepth").value=$("skidTabScrew").value==="m3"?tabCbDepth(+$("mountTabThickness").value,pr.counterboreDepth):pr.counterboreDepth; /* v0.36.0: M3 leaves 3 mm under the head; v0.33.0 (C8): M3 too (was 6.0 × 2.0) */ }
    readLinkUI(); requestUpdate(); scheduleSaveHash();
  });
  for(const id of ["skidTabBoltDia","skidTabCbDia","skidTabCbDepth"]) $(id).addEventListener("input",()=>{ $("skidTabScrew").value="custom"; Link.st.cbScrew="custom"; });
  /* v0.3.7 Pitch */
  const setPitch=v=>{ v=Math.max(-30,Math.min(30,+(+v).toFixed(3))); if(!isFinite(v)) v=0; $("pitch").value=+v.toFixed(3); readLinkUI(); update(); syncPitchUI(); scheduleSaveHash(); };
  $("pitchR").addEventListener("input",()=>setPitch($("pitchR").value));
  $("pitchDown").addEventListener("click",e=>setPitch((+Link.st.pitch||0)-(e.shiftKey?0.05:0.1)));
  $("pitchUp").addEventListener("click",e=>setPitch((+Link.st.pitch||0)+(e.shiftKey?0.05:0.1)));
  $("pitchLevel").addEventListener("click",()=>setPitch(0));
  $("pitchFrontRise").addEventListener("change",()=>{
    const lb=lastBuilt, pl=lb&&lb.P._sk&&lb.P._sk.plc, el=$("pitchFrontRise"); if(!pl) return;
    const want=el.value===""?0:+el.value; if(!isFinite(want)) return;
    // the front end's truck-forward distance from the pivot, along the flat face
    const fs=pl.f*pl.sigma, d=x=>-fs*(x-pl.skidAtX), arm=d(pl.xFrontL)-d(pl.pivot==="front"?pl.xFrontL:pl.pivot==="skid"?pl.skidAtX:pl.xRearL);
    if(!(Math.abs(arm)>1)) return;
    setPitch(Math.asin(Math.max(-1,Math.min(1,want/arm)))*180/Math.PI);
  });
  $("levelBelly").addEventListener("click",()=>{ $("bodyTopZ").value=""; $("bottomZ").value=""; Link.st.bottomZ="auto"; readLinkUI(); update(); syncHeightRange(); scheduleSaveHash(); });
  $("centreSkid").addEventListener("click",()=>{ $("skidAtX").value=""; readLinkUI(); update(); scheduleSaveHash(); });
  $("switchSkid").addEventListener("click",()=>{ $("frameMountStyle").value="skid"; update(); scheduleSaveHash(); });
  $("railSideSw").addEventListener("click",e=>{ const b=e.target.closest("button[data-side]"); if(!b) return; Link.st.railSide=b.dataset.side; refreshRailSideSw(); Shell.redrawRail(); scheduleSaveHash(); });
  $("skidHoleTbl").addEventListener("change",e=>{
    const el=e.target; if(!el.dataset||!el.dataset.hole) return;
    const v=parseFloat(el.value); if(isFinite(v)&&v>0) Link.st.overrides[el.dataset.hole]=v; else delete Link.st.overrides[el.dataset.hole];
    update(); scheduleSaveHash();
  });
  refreshRailSideSw();
}
function refreshRailSideSw(){ $("railSideSw").querySelectorAll("button").forEach(b=>b.classList.toggle("active",b.dataset.side===(Link.st.railSide||"L"))); }
const SKID_OWNED=["mountTabEnabled","mountTabLengthMode","mountTabLength","mountTabOffsetX","mountTabWidth","mountTabAngle","mountTabHoleInset",
  "wallPosition","mountTabDropZ","mountTabBridgeGap","mountTabFlattenTop","mountTabFlattenBottom","mountTabTopTilt","mountTabBottomTilt",
  "tabMountStyle","tabCounterboreEnabled","tabCounterboreScrewPreset","tabCounterboreDiameter","tabCounterboreDepth","addTabMount","evenTabMounts","clearTabInsets",
  "cornerRadiusTab","cornerRadiusTabTopFront","cornerRadiusTabTopRear","cornerRadiusTabBottomFront","cornerRadiusTabBottomRear"];
const PATTERN_IDS=["railPattern","railPatternSet","railPatternAlign","railPatternAnchorX","railPatternBodyRise","railPatternFlip","railPatternMargin","railPatternSink","railPatternFitBody","railPatternUnlock"];
function linkGating(P){
  const on=Link.linked(), SK=P._sk, mode=P.frameMountStyle;
  const opt=$("frameMountStyle").querySelector('option[value="skid"]');
  opt.disabled=!on; opt.textContent=on?"Match skid (mirrored tab), recommended with a skid":"Match skid (needs the skid in the set)";
  $("secSkidPlace").hidden=!on;
  $("skidTabBox").hidden=!(on&&mode==="skid");
  const steer=on&&mode!=="skid";
  $("steerNote").hidden=!(steer||(!on&&mode==="skid"));
  if(!on&&mode==="skid") $("steerText").textContent="Match skid needs the skid in the set (Assembly → Parts). A plain standoff tab is built meanwhile.";
  else $("steerText").textContent=(mode==="integrated"?"Through-body":"The standoff tab")+" can't mirror the skid's outline, "+(Link.st.matchHoles?"holes match, outline doesn't.":"the holes are the slider's own.");
  $("switchSkid").hidden=!on; $("matchHoles").closest("label").hidden=!steer;
  const fromSkid=(id,why)=>{ const el=$(id); if(!el) return; el.disabled=true; el.title=why; };
  for(const id of [...SKID_OWNED,...PATTERN_IDS,"chassisWidth","railSpacing","bodyWidth","refChassisBtn","refBodyBtn","addIntMount","evenIntMounts","clearIntHeights","intBoltHeight"]){ const el=$(id); if(!el) continue; if(el.dataset.tip0==null) el.dataset.tip0=el.title; el.title=el.dataset.tip0; } // v0.29.0: back to the control's own tooltip (Reset heights / Reset insets kept theirs blank)
  if(on&&mode==="skid"){
    for(const id of SKID_OWNED) fromSkid(id,"From the skid (Match skid): the tab's outline and holes mirror the skid's rail face.");
    for(const id of PATTERN_IDS) fromSkid(id,"Match skid takes every hole from the skid, not from a hardware pattern.");
  }
  if(on&&(mode==="skid"||Link.st.matchHoles)){
    for(const id of ["chassisWidth","railSpacing","bodyWidth","refChassisBtn","refBodyBtn"]) fromSkid(id,"Derived from the skid: chassis width = rail spacing + 2 × rail thickness.");
    if(mode!=="skid"){
      for(const id of PATTERN_IDS) fromSkid(id,"Hole positions come from the skid (Take hole positions from the skid).");
      for(const id of ["addTabMount","evenTabMounts","clearTabInsets","addIntMount","evenIntMounts","clearIntHeights","intBoltHeight"]) fromSkid(id,"Hole positions come from the skid.");
    }
    if(SK){ $("chassisWidth").value=+(SK.skP.widY+2*SK.skP.railThk).toFixed(3); $("railSpacing").value=SK.skP.widY; }
  }
  for(const id of ["skidTabCbDia","skidTabCbDepth","skidTabScrew"]) $(id).disabled=!Link.st.cbOn;
  $("skidAtX").placeholder=SK?`auto ${SK.plc.autoX.toFixed(1)}`:"auto";
  $("bodyTopZ").placeholder=SK?`auto ${SK.plc.autoZ.toFixed(2)}`:"auto";
}
const SliderApp_T=(P,x,u,U)=>taperedRailThicknessAt(P,clamp(x,0,P.sliderLength),clamp(u,0,U),U);
function linkPanel(P,built){
  const SK=P._sk, f2=v=>(+v).toFixed(2), fT=v=>String(+(+v).toFixed(2));
  if(!SK){ $("skidPlaceInfo").textContent="—"; return; }
  const pl=SK.plc;
  { const hh=pl.height, fx=P._heightFix, el=$("heightInfo");
    if(el){
      if(hh){
        const lay=SK.skidMode?SK.lays.R:null;
        const conn=!lay?"":lay.gap>0?` · <span class="badTxt">tab ${lay.gap.toFixed(1)} mm short of the body</span>`:lay.riser>0?` · tab web ${lay.riser.toFixed(1)} mm${lay.riser>15?' <span class="warnTxt">(long)</span>':""}`:" · tab on the body";
        const tp=hh.top, E=P._copy&&P._copy.edges, U=+P.sliderWidth;
        const topTxt=!tp?"":(()=>{ const xs=SK.plc.skidAtX, fr=SliderApp_T(P,xs,E?E.uStar:0,U), ob=SliderApp_T(P,xs,E?E.uFar:U,U);
          return `top ${fT(tp.want)} above the belly${tp.limited?` <span class="warnTxt">(limited from ${fT(tp.asked)})</span>`:" (set)"} · frame side ${fT(fr)} mm tall at the skid, outboard edge ${fT(ob)}`+
            (E&&E.meet?` · level across the width at x ${E.meet[0].toFixed(0)}…${E.meet[1].toFixed(0)}`:"")+(E?` · thinnest wall ${fT(E.thin)} at x ${(+E.thinAt).toFixed(0)}`:"")+` · lowest top allowed ${fT(Math.ceil(tp.min*10-1e-6)/10)}${Link.st.copyFloor?" · nothing below the skid":""}<br>`; })();
        el.innerHTML=topTxt+`bottom ${hh.want>=0?"+":""}${fT(hh.want)} mm vs the skid${hh.auto?(hh.autoWhy==="heads"?" (auto: raised so the body clears the tab's screw heads)":" (auto: flush)"):""} · flat face ${pl.bodyTopZ>=0?"+":""}${fT(pl.bodyTopZ)}`+conn+
          (fx&&fx.up>1e-3?` · body thickened +${fT(fx.up)} mm for the bolts`:"")+(fx&&fx.pad>1e-3?` · pad +${fT(fx.pad)} mm at the bolts`:"")+
          (hh.limited?` · <span class="warnTxt">limited to ${fT(hh.limit)}: bolt ${hh.limitHole} needs body under it</span>`:"")+
          (()=>{ const bp=Link.bottomProfiles(P,SK); if(!bp) return ""; return bp.below>0.05?` · <span class="warnTxt">bottom ${fT(bp.below)} mm below the skid's at x ${fT(bp.atWorst)}</span>`:` · bottom vs the skid: ${bp.above<0.05?"flush":"never below"}${P._copy?" (copied)":""}`; })();
      } else {
        const b=pl.bodyTopZ-Link.sliderDepth(P)-Link.lowestZ(SK.I);
        el.innerHTML=`bottom ${b>=0?"+":""}${fT(b)} mm vs the skid (set by Flat face height / the older rule) · <span class="warnTxt">saved before Slider height existed: press Auto height (or Flush) to use the new default</span>`;
      }
    }
    $("bottomZ").placeholder=hh?(hh.auto?`auto ${hh.want>=0?"+":""}${fT(hh.want)}`:""):"older rule";
    if(document.activeElement!==$("bottomZR")) syncHeightRange();
  }
  syncCopyUI(P);
  { const el=$("pitchInfo");
    if(el){ const sg=v=>(v>=0?"+":"−")+fT(Math.abs(v));
      el.innerHTML=pl.pitch?`front end ${sg(pl.rise.front)} mm · at the skid ${sg(pl.rise.skid)} mm · rear end ${sg(pl.rise.rear)} mm (vs level, about the ${{rear:"rear end",skid:"skid centre",front:"front end"}[pl.pivot]}) · the tab sits ${fT(Math.abs(pl.pitch))}° off square to the plate`
        :"Level with the skid. If the body sits nose-up or nose-down against the frame rail, pitch the slider to follow it.";
    }
    syncPitchUI();
  }
  $("skidPlaceInfo").innerHTML=`Skid centre at x ${fT(pl.skidAtX)} · flat face ${pl.bodyTopZ>=0?"+":""}${fT(pl.bodyTopZ)} mm vs the skid belly${Math.abs(pl.bodyTopZ-pl.autoZ)<1e-9?(pl.autoRule==="bolt"?" (auto: bolts at the slider's Bolt height below the flat face)":" (auto: level with the belly)"):""} · flat face up, rock face down${pl.pitch?` · pitched ${pl.pitch>0?"+":""}${fT(pl.pitch)}° (front ${pl.pitch>0?"up":"down"})`:""} · slider front toward the truck's ${pl.sigma===pl.f?"front":"rear"} · rail outside at ${fT(SK.skP.widY/2+SK.skP.railThk)} mm from the centreline`;
  if(SK.skidMode){
    const lay=SK.lays.R, n=lay.holes.filter(h=>h.onFace).length;
    $("skidTabInfo").innerHTML=`Outline: ${fT(lay.xhi-lay.xlo)} mm long × ${fT(SK.RI.R.zRange[1]-SK.RI.R.zRange[0])} mm tall, ${n} hole${n===1?"":"s"} per side`+
      `${SK.same?"":" · <span class=\"warnTxt\">left and right faces differ, each side is built from its own</span>"} · ${lay.gap>0?`<span class="badTxt">doesn't reach the body (${lay.gap.toFixed(1)} mm gap)</span>`:lay.riser>0?`reaches ${lay.riser.toFixed(1)} mm up to the body on its web`:`sits on the body over ${lay.bonded.toFixed(0)} mm${lay.bonded<15?" <span class=\"warnTxt\">(short)</span>":""}`}`+
      (lay.monotone?"":` · <span class="warnTxt">outline not x-monotone: no bond web</span>`);
    const rows=lay.holes.map(h=>`<tr><td>${h.id}</td><td>${h.src.kind}${h.onFace?"":" (off face)"}</td><td>${f2(h.src.d)} ${h.nominal}${h.tap?" tap":""}</td>`+
      `<td class="c"><input class="cell" type="number" step="0.1" min="1" max="12" data-hole="${h.id}" value="${+Link.st.overrides[h.id]||""}" placeholder="${f2(h.d)}" aria-label="${h.id} slider hole diameter"></td>`+
      `<td>${h.cbOn?`${f2(h.cbD)}×${f2(h.cbDepth)}`:"—"}</td><td>${f2(SK.plc.toI(h.x,h.v)[0])}, ${f2(SK.plc.toI(h.x,h.v)[1])}</td></tr>`).join("");
    $("skidHoleTbl").innerHTML=`<table><tr><th>Hole</th><th>Kind</th><th>Skid Ø</th><th>Slider Ø</th><th>C/bore</th><th>x, z</th></tr>${rows}</table><div class="hint" style="margin:4px 0 0">Blank slider Ø = automatic (clearance for the skid hole's screw size). x, z on the rail face, from the skid centre / belly.</div>`;
  }
  Shell.drawRailElevation($("skidRailView"),Link.st.railSide||"L",P);
}
/* BOOT -- called by the shell with the slider half of the combined link (or
   of an old standalone link), or null for a fresh page. */
function boot(state){
  initSelects();
  refreshPlanLabel();
  $("vehiclePreset").value=2; // 1/10 trail default
  if(!(state&&applyState(state))){ setMode(false); renderMountList(); renderTabMountList(); renderLipZoneList(); renderIntMountList(); renderFitCutList(); }
  initLinkUI();
  update();
}
