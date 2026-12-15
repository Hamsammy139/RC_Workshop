/* ============================================================================
   src/plate/plate-ui.js — v0.10.0: the Plate tab. The UI code of the standalone HamSammy's RC Plate Generator (RC plate
   designer/plate_designer-final.html, frozen in oracles/plate_designer_frozen-2026-11-29.html) from its VIEWPORT section
   to its end, verbatim but for the fold-in edits marked "v0.10.0": the shared viewport (one part per colour), the set's
   link, the tab's tag on the file names, Reset with Undo, Basic / Advanced on the tab's pane, and boot() inside the
   shell (src/shell/foldkit.js). Its geometry is plate-core.js (verbatim; it draws the text on a canvas, so it runs in a
   browser only). Inside PlateApp ($ adds "pl-").
   ========================================================================== */
// v0.24.0 (Remove_Colour_and_Material_Options_Spec.md §6): no material choice (the four colours stay). The tag still hashes it at
// its v0.23.0 default, so every plate keeps its tag.
const TAG_LEGACY = { material: "PLA" };
const K = foldKit({ key: "plate", pre: "pl", letter: "P", $, design: () => designState(), tag: () => "P" + setTag(Object.assign({}, TAG_LEGACY, designState())).slice(1), files: n => files(n), exportFile: k => exportFile(k), setMode: adv => setMode(!adv) });
/* ============================================================
   VIEWPORT — v0.10.0 (fold-in): the shared viewport replaces the standalone's own WebGL view; each colour level is
   its own part, in its own colour (the plate's colours are shown as picked, whatever the theme)
   ============================================================ */
let dist=0, userTouchedView=false; // the standalone's camera state, no longer used
function setMesh(pos,color){
  void pos; void color; const B=lastBuilt, P=lastP; if(!B||!P) return;
  const cols=[P.plateColor,P.borderColor,P.ornamentColor,P.textColor].map(h=>parseInt(String(h).replace("#",""),16)||0x9AA5B1);
  K.show(B.levelPos.map((p,i)=>({pos:p,color:cols[i],part:LEVEL_NAMES[i]})).filter(it=>it.pos.length));
}

function drawPlan(P,boxesMM){
  const c=$("planc"), x=c.getContext("2d"), Wc=c.width, Hc=c.height;
  x.clearRect(0,0,Wc,Hc);
  const k=Math.min((Wc-24)/P.plateW,(Hc-24)/P.plateH), M=[Wc/2,Hc/2];
  const X=xm=>M[0]+xm*k, Y=ym=>M[1]-ym*k;
  x.fillStyle="#0F171C"; x.fillRect(0,0,Wc,Hc);
  for(const b of boxesMM){
    x.fillStyle=(b.level===0)?P.plateColor:(b.level===1)?P.borderColor:(b.level===2)?P.ornamentColor:P.textColor;
    const x0=X(b.x0), x1=X(b.x1), y0=Y(b.y1), y1=Y(b.y0);
    x.fillRect(x0,y0,Math.max(0.6,x1-x0),Math.max(0.6,y1-y0));
  }
  x.strokeStyle="#22323C"; x.lineWidth=1;
  x.strokeRect(X(-P.plateW/2)+0.5,Y(P.plateH/2)+0.5,P.plateW*k-1,P.plateH*k-1);
}

/* ============================================================
   STL EXPORT (binary) — identical technique to the reference file
   ============================================================ */
function exportSTL(pos,name){ return K.download(K.stl(pos,name),name,"model/stl"); } // v0.10.0: the shared STL writer

/* ============================================================
   3MF EXPORT (multi-color, one object per level)
   Plain binary STL has no concept of "object" or "color" at all — every
   part is just triangles, so a slicer has to guess where one printed piece
   ends and the next begins purely from which triangles happen to touch.
   With hundreds of small raised/recessed boxes per level, that guess comes
   back as hundreds of tiny parts to individually re-color: exactly the
   "ton of objects" problem.
   3MF fixes this at the FORMAT level instead of the geometry level: it's a
   zip of XML with an explicit <object> per part, each taggable with a
   name and a suggested color via <basematerials>. So rather than merging
   thousands of boxes into one watertight mesh (a much bigger rewrite),
   each color LEVEL's boxes are kept exactly as generated but wrapped as
   one named, pre-tinted 3MF object — background / border / ornament /
   text become 4 objects total, ready to assign one AMS/filament slot each
   in a multi-material slicer, with no manual painting.
   The ZIP is the page's own store-only writer (no compression codec needed).
   ============================================================ */
/* v0.13.0 (Release B): the page's one ZIP writer (src/shell/zip.js), with the standalone's stamp kept: no UTF-8 flag and
   a fixed Jan 1 1980 time, so the 3MF's bytes are as before */
function zip3mf(files){ return new Blob([makeZip(files,null,{flag:0,dosTime:0,dosDate:(1<<9)|(1<<5)|1})],{type:"model/3mf"}); }

const LEVEL_NAMES=["Plate background","Border","Ornament","Text"];
function build3MF(P,built){
  const objects=[], baseEntries=[];
  let nextId=2; // id 1 is reserved for the basematerials group
  for(let Lv=0;Lv<4;Lv++){
    const posArr=built.levelPos[Lv];
    if(!posArr || posArr.length===0) continue;
    const color=[P.plateColor,P.borderColor,P.ornamentColor,P.textColor][Lv];
    const pIndex=baseEntries.length;
    baseEntries.push(`<base name="${LEVEL_NAMES[Lv]}" displaycolor="${color.toUpperCase()}FF"/>`);

    // weld coincident vertices (rounded to 0.0005mm) so the mesh is a
    // reasonable size instead of 3 unique vertices per triangle
    const vMap=new Map(), vx=[], vy=[], vz=[], idx=[];
    const key=(x,y,z)=>Math.round(x*2000)+","+Math.round(y*2000)+","+Math.round(z*2000);
    for(let i=0;i<posArr.length;i+=3){
      const x=posArr[i],y=posArr[i+1],z=posArr[i+2],k=key(x,y,z);
      let id=vMap.get(k);
      if(id===undefined){ id=vx.length; vMap.set(k,id); vx.push(x); vy.push(y); vz.push(z); }
      idx.push(id);
    }
    const vLines=new Array(vx.length);
    for(let i=0;i<vx.length;i++) vLines[i]=`<vertex x="${vx[i].toFixed(4)}" y="${vy[i].toFixed(4)}" z="${vz[i].toFixed(4)}"/>`;
    const tLines=new Array(idx.length/3);
    for(let i=0,t=0;i<idx.length;i+=3,t++) tLines[t]=`<triangle v1="${idx[i]}" v2="${idx[i+1]}" v3="${idx[i+2]}"/>`;

    objects.push(`<object id="${nextId}" type="model" pid="1" pindex="${pIndex}" name="${LEVEL_NAMES[Lv]}"><mesh><vertices>${vLines.join("")}</vertices><triangles>${tLines.join("")}</triangles></mesh></object>`);
    nextId++;
  }
  const items=[]; for(let id=2;id<nextId;id++) items.push(`<item objectid="${id}"/>`);

  const model=`<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="en-US" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
<resources>
<basematerials id="1">${baseEntries.join("")}</basematerials>
${objects.join("\n")}
</resources>
<build>${items.join("")}</build>
</model>`;

  const contentTypes=`<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/></Types>`;
  const rels=`<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>`;

  const enc=new TextEncoder();
  return zip3mf([
    {name:"[Content_Types].xml", data:enc.encode(contentTypes)},
    {name:"_rels/.rels", data:enc.encode(rels)},
    {name:"3D/3dmodel.model", data:enc.encode(model)}
  ]);
}
function exportThreeMF(P,built,name){ // v0.10.0: the tab's download
  return K.download(build3MF(P,built),name,"model/3mf");
}

/* ============================================================
   STATE
   ============================================================ */
const MAX_PIXELS=4_000_000; // clamp raster resolution so huge/custom plates stay responsive
function clampRes(P,res){
  const want=P.plateW*res*P.plateH*res;
  return want>MAX_PIXELS ? Math.max(2,Math.sqrt(MAX_PIXELS/(P.plateW*P.plateH))) : res;
}

function readP(){
  return {
    plateW:+$("plateW").value, plateH:+$("plateH").value, cornerR:+$("cornerR").value, thickness:+$("thickness").value,
    holeCount:+$("holeCount").value, holeD:+$("holeD").value, holeInsetTop:+$("holeInsetTop").value, holeInsetSide:+$("holeInsetSide").value,
    topText:$("topText").value, midText:$("midText").value, bottomText:$("bottomText").value,
    font:$("font").value, topFontOn:$("topFontOn").checked, topFont:$("topFont").value,
    letterSpace:+$("letterSpace").value,
    topTextScale:+$("topTextScale").value, midTextScale:+$("midTextScale").value, bottomTextScale:+$("bottomTextScale").value,
    textMode:$("textMode").value, textHeight:+$("textHeight").value,
    borderOn:$("borderOn").checked, borderStyle:$("borderStyle").value, borderInset:+$("borderInset").value, borderWidth:+$("borderWidth").value,
    borderMode:$("borderMode").value, borderHeight:+$("borderHeight").value,
    ornament:$("ornament").value, ornamentPos:$("ornamentPos").value, ornamentSize:+$("ornamentSize").value,
    ornamentMode:$("ornamentMode").value, ornamentHeight:+$("ornamentHeight").value,
    plateColor:$("plateColor").value, textColor:$("textColor").value, borderColor:$("borderColor").value, ornamentColor:$("ornamentColor").value,
    nozzle:+$("nozzle").value,
    previewRes:+$("previewRes").value, exportRes:+$("exportRes").value
  };
}

function applyScalePreset(i){
  const s=SCALES[i]; if(!s||s.den==null) return;
  $("plateW").value=(REAL_W/s.den).toFixed(2);
  $("plateH").value=(REAL_H/s.den).toFixed(2);
  $("cornerR").value=Math.max(0.15,+((REAL_R/s.den)).toFixed(2));
  $("holeD").value=Math.max(0.2,+((REAL_HOLE_D/s.den)).toFixed(2));
  $("holeInsetTop").value=Math.max(0.4,+((REAL_HOLE_INSET_TOP/s.den)).toFixed(2));
  $("holeInsetSide").value=Math.max(0.4,+((REAL_HOLE_INSET_SIDE/s.den)).toFixed(2));
  $("hudScale").textContent="1/"+s.den;
  update(); K.persist();
}
function applyStylePreset(i){
  const s=STYLE_PRESETS[i]; if(!s) return;
  $("plateColor").value=s.plate; $("textColor").value=s.text; $("borderColor").value=s.border; $("ornamentColor").value=s.ornColor;
  $("font").value=s.font; $("topFontOn").checked=s.topFontOn; $("topFont").value=s.topFont;
  $("ornament").value=s.orn; $("ornamentPos").value=s.ornPos;
  $("borderOn").checked=s.borderOn;
  $("topText").value=s.top; $("midText").value=s.mid; $("bottomText").value=s.bottom;
  // size the ornament off the actual band height it will sit in, not raw
  // plate height — a fixed fraction of plateH overshoots a lot at 2:1
  const Ltmp=computeLayout(readP());
  const bandH=(s.orn==="sunburst"||s.orn==="star")?(Ltmp.bandTop[1]-Ltmp.bandTop[0])*0.7:Ltmp.margin*0.85;
  $("ornamentSize").value=Math.max(1,Math.min(20,+bandH.toFixed(2)));
  update(); K.persist();
}
function initPresets(){
  const sp=$("scalePreset"), tp=$("stylePreset"), font=$("font"), topFont=$("topFont");
  SCALES.forEach((s,i)=>{ const o=document.createElement("option"); o.value=i; o.textContent=s.label; sp.appendChild(o); });
  sp.value=1; // 1/10 default

  const CATS=[...new Set(FONTS.map(f=>f.cat))];
  for(const sel of [font,topFont]){
    CATS.forEach(cat=>{
      const g=document.createElement("optgroup"); g.label=cat;
      FONTS.filter(f=>f.cat===cat).forEach(f=>{ g.appendChild(new Option(f.fam,f.k)); });
      sel.appendChild(g);
    });
  }
  font.value="archivo"; topFont.value="oswald";

  STYLE_PRESETS.forEach((s,i)=>{ const o=document.createElement("option"); o.value=i; o.textContent=s.name; tp.appendChild(o); });
  tp.value=1; // Golden State Sunset default

  sp.addEventListener("change",()=>applyScalePreset(+sp.value));
  tp.addEventListener("change",()=>applyStylePreset(+tp.value));
}

async function ensureFontsReady(P){
  const specs=new Set();
  const add=f=>specs.add(`${f.w} 16px "${f.fam}"`);
  add(FONT_BY_KEY[P.font]);
  if(P.topFontOn&&P.topFont) add(FONT_BY_KEY[P.topFont]);
  try{ await Promise.all([...specs].map(s=>document.fonts.load(s))); }catch(e){}
}

let lastBuilt=null, lastP=null, updateToken=0;
async function update(){
  const token=++updateToken;
  const P=readP();

  $("cornerRV").textContent=P.cornerR.toFixed(2);
  $("thicknessV").textContent=P.thickness.toFixed(1);
  $("holeDV").textContent=P.holeD.toFixed(2);
  $("holeInsetTopV").textContent=P.holeInsetTop.toFixed(1);
  $("holeInsetSideV").textContent=P.holeInsetSide.toFixed(1);
  $("letterSpaceV").textContent=P.letterSpace.toFixed(2);
  $("topTextScaleV").textContent=P.topTextScale+"%";
  $("midTextScaleV").textContent=P.midTextScale+"%";
  $("bottomTextScaleV").textContent=P.bottomTextScale+"%";
  $("textHeightV").textContent=P.textHeight.toFixed(2);
  $("borderInsetV").textContent=P.borderInset.toFixed(2);
  $("borderWidthV").textContent=P.borderWidth.toFixed(2);
  $("borderHeightV").textContent=P.borderHeight.toFixed(2);
  $("ornamentSizeV").textContent=P.ornamentSize.toFixed(1);
  $("ornamentHeightV").textContent=P.ornamentHeight.toFixed(2);
  $("previewResV").textContent=P.previewRes;
  $("exportResV").textContent=P.exportRes;

  const holeOn=P.holeCount>0;
  $("holeD").disabled=$("holeInsetTop").disabled=$("holeInsetSide").disabled=!holeOn;
  $("borderStyle").disabled=$("borderInset").disabled=$("borderWidth").disabled=$("borderMode").disabled=$("borderHeight").disabled=!P.borderOn;
  const ornOn=P.ornament!=="none";
  $("ornamentSize").disabled=$("ornamentMode").disabled=$("ornamentHeight").disabled=$("ornamentPos").disabled=!ornOn;
  $("rowTopFont").style.display=$("topFont").style.display=P.topFontOn?"":"none";
  $("topFont").disabled=!P.topFontOn;

  if(!(P.plateW>P.plateH) || !(P.plateW>4) || !(P.plateH>2)){
    $("note").className="bad";
    $("note").textContent="Plate width must exceed height (landscape) and both must be a few mm at least.";
    $("dl").disabled=$("dl3mf").disabled=true;
    return;
  }
  $("dl").disabled=$("dl3mf").disabled=false;

  await ensureFontsReady(P);
  if(token!==updateToken) return;

  const res=clampRes(P,P.previewRes);
  const built=buildPlate(P,res);
  if(token!==updateToken) return;
  lastBuilt=built; lastP=P;

  if(!userTouchedView) dist=Math.max(6,P.plateW*2.75); // auto-frame until the user takes the camera themselves
  setMesh(built.pos,built.color);
  drawPlan(P,built.boxesMM);

  $("mSize").innerHTML=P.plateW.toFixed(1)+" × "+P.plateH.toFixed(1)+'<span class="u">mm</span>';
  const sp=SCALES.find((s,i)=>i===+$("scalePreset").value);
  $("mScale").textContent=(sp&&sp.den)?("1/"+sp.den):"custom";
  $("mThick").innerHTML=P.thickness.toFixed(2)+'<span class="u">mm</span>';
  $("mTextSize").innerHTML=(built.minFontMM!=null?(built.minFontMM*0.72).toFixed(2):"—")+'<span class="u">mm</span>';
  $("mHoles").textContent=holeOn?(P.holeCount+" × "+P.holeD.toFixed(1)+"mm"):"none";
  $("mTri").textContent=built.triCount.toLocaleString();

  const nz=P.nozzle;
  const borderFeat=borderLineMM(P), iconFeat=ornamentFinestFeatureMM(P);
  const finestMechFeat=[borderFeat,iconFeat].filter(v=>v!=null).sort((a,b)=>a-b)[0]??null;
  const recNozzle=recommendedNozzleMM(finestMechFeat);
  $("mNozzle").textContent=recNozzle==null?"<0.2mm":recNozzle.toFixed(1)+"mm";
  $("mNozzle").parentElement.classList.toggle("warn",(recNozzle==null||recNozzle<nz));

  let note="", cls="";
  const capMM=built.minFontMM!=null?built.minFontMM*0.72:null;
  const minSafeCapMM=nz*3; // at the default 0.4mm nozzle this is the same 1.2mm floor as before
  if(P.thickness<nz*2){ cls="bad"; note=`Plate is thinner than ${(nz*2).toFixed(1)}mm (2 lines at a ${nz}mm nozzle) — it may not print solid.`; }
  else if(borderFeat!=null && borderFeat<nz){ cls="warn"; note=`Border frame line (${borderFeat.toFixed(2)}mm) is thinner than your ${nz}mm nozzle — it may not resolve cleanly.`; }
  else if(iconFeat!=null && iconFeat<nz){ cls="warn"; note=`The ${ICON_LABEL[P.ornament]||P.ornament} icon's finest detail (~${iconFeat.toFixed(2)}mm) is thinner than your ${nz}mm nozzle and will blur together — try a ${recNozzle==null?"finer":recNozzle+"mm"} nozzle, a bigger Size, or a bolder icon like the wrench or lightning bolt.`; }
  else if(!P.topText && !P.midText && !P.bottomText){ cls="warn"; note="All three text lines are empty — add at least a plate number."; }
  else if(capMM!=null && capMM<minSafeCapMM){ cls="warn"; note=`Fitted text is quite small (~${capMM.toFixed(2)}mm cap height, under the ~${minSafeCapMM.toFixed(1)}mm your ${nz}mm nozzle needs for crisp letterforms) — shorten the text, raise its size, or use a finer nozzle.`; }
  else { note=`${P.plateW.toFixed(0)}×${P.plateH.toFixed(0)}mm plate, ${built.triCount.toLocaleString()} triangles. STL for single-color printing, 3MF for one pre-colored object per part.`; }
  $("note").className=cls; $("note").textContent=note;
}

function baseFileName(P){
  return `plate_${(P.topText||P.midText||"custom").replace(/[^a-z0-9]+/gi,"_").toLowerCase()}_${P.plateW.toFixed(0)}x${P.plateH.toFixed(0)}`;
}
$("dl").addEventListener("click",async ()=>{
  if(!lastP) return;
  const btn=$("dl"), old=btn.textContent;
  btn.disabled=true; btn.textContent="Building…";
  await new Promise(r=>setTimeout(r,10)); // let the label repaint before the heavier export build
  try{
    const res=clampRes(lastP,lastP.exportRes);
    const built=buildPlate(lastP,res);
    exportSTL(built.pos,K.name(baseFileName(lastP)+".stl"));
  } finally { btn.disabled=false; btn.textContent=old; }
});
$("dl3mf").addEventListener("click",async ()=>{
  if(!lastP) return;
  const btn=$("dl3mf"), old=btn.textContent;
  btn.disabled=true; btn.textContent="Building…";
  await new Promise(r=>setTimeout(r,10));
  try{
    const res=clampRes(lastP,lastP.exportRes);
    const built=buildPlate(lastP,res);
    exportThreeMF(lastP,built,K.name(baseFileName(lastP)+".3mf"));
  } finally { btn.disabled=false; btn.textContent=old; }
});

/* unit converter — either field drives the other */
let cvBusy=false;
$("cvMM").addEventListener("input",()=>{
  if(cvBusy)return; cvBusy=true;
  const v=+$("cvMM").value; $("cvIN").value=isFinite(v)?+(v/25.4).toFixed(4):"";
  cvBusy=false;
});
$("cvIN").addEventListener("input",()=>{
  if(cvBusy)return; cvBusy=true;
  const v=+$("cvIN").value; $("cvMM").value=isFinite(v)?+(v*25.4).toFixed(2):"";
  cvBusy=false;
});

const LIVE_IDS=["plateW","plateH","cornerR","thickness","holeCount","holeD","holeInsetTop","holeInsetSide",
  "topText","midText","bottomText","font","topFontOn","topFont","letterSpace","topTextScale","midTextScale","bottomTextScale",
  "textMode","textHeight","borderOn","borderStyle","borderInset","borderWidth","borderMode","borderHeight",
  "ornament","ornamentPos","ornamentSize","ornamentMode","ornamentHeight",
  "plateColor","textColor","borderColor","ornamentColor","nozzle","previewRes","exportRes"];
LIVE_IDS.forEach(id=>{ $(id).addEventListener("input",update); $(id).addEventListener("change",update); });

// v0.15.0 (small Release D): a fresh plate opens at the truck's scale (Shell.truckScale(), 1/10 unless the Slider tab says otherwise)
const truckIdx=()=>{ const n=typeof Shell!=="undefined"&&Shell.truckScale?Shell.truckScale():10, i=SCALES.findIndex(s=>s.den===n); return i<0?1:i; };
function doReset(){ K.undoable("Reset the plate to the fresh page's (the truck's scale, Golden State Sunset).",()=>{ // v0.10.0: with Undo
  $("scalePreset").value=truckIdx(); applyScalePreset(truckIdx());
  $("stylePreset").value=1; applyStylePreset(1);
  $("thickness").value=1.2; $("holeCount").value=0;
  $("letterSpace").value=0.06; $("topTextScale").value=100; $("midTextScale").value=100; $("bottomTextScale").value=100;
  $("textMode").value="emboss"; $("textHeight").value=0.4;
  $("borderStyle").value="solid"; $("borderInset").value=1; $("borderWidth").value=1; $("borderMode").value="emboss"; $("borderHeight").value=0.3;
  $("nozzle").value="0.2"; $("previewRes").value=6; $("exportRes").value=12;
  $("topFontOn").checked=false;
  }); K.refit(); update(); K.persist();
}
$("reset").addEventListener("click",doReset);

/* ---- Basic / Advanced mode: display filter only, no geometry change ---- */
let basicMode=false;
function setMode(basic){
  basicMode=basic;
  K.setMode(!basic); // v0.10.0: the tab's own pane, not the page
}
$("modeBasicBtn").addEventListener("click",()=>{setMode(true); K.persist();});
$("modeAdvBtn").addEventListener("click",()=>{setMode(false); K.persist();});

/* ---- save/share a build as a URL hash ---- */
const PERSIST_IDS=["scalePreset","stylePreset",...LIVE_IDS];
const PERSIST_CHECKBOXES=new Set(["topFontOn","borderOn"]);
function serializeConfig(){
  const o={};
  for(const id of PERSIST_IDS){ const el=$(id); o[id]=PERSIST_CHECKBOXES.has(id)?el.checked:el.value; }
  o._mode=basicMode?"basic":"advanced";
  return o;
}
function applyConfig(o){
  for(const id of PERSIST_IDS){
    if(!(id in o)) continue;
    const el=$(id);
    if(PERSIST_CHECKBOXES.has(id)) el.checked=!!o[id]; else el.value=o[id];
  }
  setMode(o._mode==="basic");
}
// v0.10.0: the set's link keeps these settings (Shell); the tooltips are the shell's

/* ---- v0.10.0: boot inside the shell ---- */
const looksLike=o=>!!o&&typeof o==="object"&&!Array.isArray(o)&&"plateW" in o&&("topText" in o||"midText" in o||"scalePreset" in o);
function getState(){ return serializeConfig(); }
function designState(){ const o=serializeConfig(); delete o._mode; return o; }
function applyState(o){
  if(!looksLike(o)) return false;
  applyConfig(o);
  if(K.booted()){ K.quiet(); K.refit(); update(); K.persist(); }
  return true;
}
// the files: the STL and the multi-colour 3MF, built at the export resolution
function files(namesOnly){
  const P=lastP||readP(); if(!(P.plateW>P.plateH)) return [];
  const s=K.name(baseFileName(P)+".stl"), m=K.name(baseFileName(P)+".3mf");
  if(namesOnly) return [{name:s,data:null,part:"plate",kind:"stl"},{name:m,data:null,part:"plate",kind:"3mf"}];
  const built=buildPlate(P,clampRes(P,P.exportRes));
  return [{name:s,data:K.stl(built.pos,s),part:"plate",kind:"stl"},{name:m,data:build3MF(P,built),part:"plate",kind:"3mf"}];
}
function bomLines(){
  const P=lastP; if(!P) return []; const fs=files(true), sp=SCALES[+$("scalePreset").value];
  return [`  License plate ${K.tag()}: ${P.plateW.toFixed(1)} × ${P.plateH.toFixed(1)} × ${P.thickness} mm${sp&&sp.den?` (1/${sp.den})`:""}: "${[P.topText,P.midText,P.bottomText].filter(Boolean).join(" / ")}"`,
    `      ${fs[0].name}  (one colour)`, `      ${fs[1].name}  (one object per colour: plate, border, ornament, text)`];
}
async function blobBytes(b){ return b instanceof Blob ? new Uint8Array(await b.arrayBuffer()) : b; }
function exportFile(kind){
  if(!lastP) return null;
  if(kind==="3mf"){ const f=files(false)[1]; return K.download(f.data,f.name,"model/3mf"); }
  if(kind==="zip"){ const fs=files(false); Promise.all(fs.map(f=>blobBytes(f.data))).then(ds=>K.zip(fs.map((f,i)=>({name:f.name,data:ds[i]})),bomLines(),"Plate")); return `${K.tag()}_plate.zip`; }
  const f=files(false)[0]; return K.download(f.data,f.name,"model/stl");
}
// v0.10.0: for the tests (the same P built here and in the frozen standalone)
function testBuild(P){ return buildPlate(P,clampRes(P,P.previewRes)).pos; }
function boot(state){
  K.wire();
  initPresets();
  if(!(state&&looksLike(state))){ setMode(false); $("scalePreset").value=truckIdx(); applyScalePreset(truckIdx()); applyStylePreset(1); } else applyConfig(state);
  LIVE_IDS.forEach(id=>{ $(id).addEventListener("input",K.persist); $(id).addEventListener("change",K.persist); });
  update(); K.boot(); K.after();
}
