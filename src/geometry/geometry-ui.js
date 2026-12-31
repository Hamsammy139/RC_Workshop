/* ============================================================================
   src/geometry/geometry-ui.js, v0.16.0: the Link geometry tab. The app layer of the standalone 4-link geometry page
   (RC geometry/4-link geometry.html, v2, frozen as oracles/link_geometry_frozen-2026-11-30.html), verbatim except for the
   fold-in edits marked "v0.16.0": its ids go through $ (the tab's prefix), the design lives in the set's link (K.persist),
   the saved setups through the shell (K.store, the standalone's own keys), the "?" are the shell's tooltips (data-tip),
   Simple / Full is the app's Basic / Advanced, Reset is the dock's with Undo, and boot(state) runs it inside the shell.
   The geometry (geometry-core.js) is the standalone's, character for character. The tab never changes the set tag.
   ========================================================================== */
const K = foldKit({ key: "geometry", pre: "ge", letter: "K", $, design: () => designState(), files: n => files(n), exportFile: k => exportFile(k), setMode: adv => setMode(!adv) });
const Q = sel => [...document.querySelectorAll(".ge-scope " + sel)]; // v0.16.0: the standalone's page-wide selectors, inside this tab
const tipOf = k => esc((HELP[k] || ["", ""])[1]); // v0.16.0: the "?" text, for the shell's tooltip
/* ---------- app layer: storage, the page's state, drawing, tables and inputs (everything above is pure) ---------- */
// v0.16.0: the design lives in the set's link (K.persist) instead of this page's own browser storage key
function save(){K.persist();after();}
// v0.34.0 (Wheelbase_and_Shock_Length_Presets_Spec.md): the fresh truck's wheelbase is 313 (the frozen DEFAULT says 318,
// which is nobody's truck); presets for the wheelbase and the shock size, from common 1/10 listings (spec §1)
const FRESH_WB=typeof window!=="undefined"&&window.__rssdOldWbFresh?318:313, WB_PRESETS=[313,324,330]; // the older browser checks keep 318 (helpers.js)
const SHOCK_SIZES=[[70,53],[80,60],[90,67],[95,69],[100,78],[110,77]]; // [extended, compressed] eye to eye, mm
// v0.43.0 (Manuals_Findings_and_Improvements_Spec.md): the example truck's links are as long as common 1/10 kits' (lowers 118 / 136,
// uppers 108 / 130, front / rear), its frame mounts leave room for a skid with link bolts 38.5 apart, and its shocks are the 90 size.
// Its shocks allow about 22° of flex per axle, so it asks for 20. The frozen DEFAULT in geometry-core.js is untouched
const OLD_LINKS=typeof window!=="undefined"&&window.__rssdOldLinksFresh; // the older browser checks keep the earlier links (helpers.js)
const EXAMPLE={front:{lower:[11,128],upper:[6,112.5]},rear:{lower:[11,146.5],upper:[8,137]}}; // inboard of the axle: axle end, frame end
const freshState=()=>{const s=clone(DEFAULT);s.wb=FRESH_WB;if(OLD_LINKS)return s;
  ['front','rear'].forEach(k=>{const a=s[k],E=EXAMPLE[k];
    [['lower',E.lower],['lowerR',E.lower],['upper',E.upper],['upperR',E.upper],['upper3',E.upper]].forEach(([lk,u])=>{a[lk].ax.u=u[0];a[lk].fr.u=u[1];});
    a.shock.min=67;a.shock.max=90;a.shock.fr.z=109.5;});
  s.need=20;return s;};
// v0.43.0: a new wheelbase moves the rear axle; the skid and the front axle stay, so only the rear links change length. Returns the
// change, or null when the rear links would come out too short to be links (then they keep their mounts)
const linkGroups=k=>is3(k)?['lower','upper3'].concat(isAsym(k)?['lowerR']:[]):['lower','upper'].concat(isAsym(k)?['lowerR','upperR']:[]);
const REAR_LINKS=['lower','lowerR','upper','upperR','upper3'];
function setWheelbase(v){
  const d=v-state.wb,r=state.rear,used=linkGroups('rear'),fits=used.every(l=>r[l].fr.u+d-r[l].ax.u>=20); // the links not in use never block it
  if(fits)REAR_LINKS.forEach(l=>{r[l].fr.u=+Math.max(r[l].fr.u+d,r[l].ax.u+20).toFixed(3);});
  state.wb=v;return fits?d:null;
}
function wheelbaseUndoable(v,what){
  const from=+(+state.wb).toFixed(2);let d=0;
  K.undoable(()=>`${what}: ${from} → ${+v.toFixed(2)} mm. ${d===null?'The rear links would be too short, so their mounts stayed: check them.':`Rear links ${+Math.abs(d).toFixed(1)} mm ${d>0?'longer':'shorter'}, front links unchanged.`}`,()=>{d=setWheelbase(v);});
  syncGlobals();renderFields();renderSimple();
}
const wbSel=(id,cls)=>{const cur=WB_PRESETS.find(x=>Math.abs(x-state.wb)<1e-6);return `<select id="${id}" class="geWbPreset${cls?' '+cls:''}" aria-label="Wheelbase preset">${WB_PRESETS.map(w=>`<option value="${w}"${w===cur?' selected':''}>${w} mm</option>`).join('')}<option value=""${cur?'':' selected'}>Typed</option></select>`;}; // the current value marked, so a fresh render needs no sync
const shockSizeOf=sk=>{const h=SHOCK_SIZES.find(([x,n])=>Math.abs(sk.max-x)<1e-6&&Math.abs(sk.min-n)<1e-6);return h?h[0]:null;};
let state=freshState();
Object.assign(HELP,{ // v0.34.0: the presets' "?" (app layer; the frozen HELP is untouched in geometry-core.js)
  wbPreset:['Wheelbase preset','Common 1/10 wheelbases: 313 is the most common, then 324 and 330. Picking one moves the rear axle and changes only the rear links to suit; the skid and the front links stay (with Undo). Typing a wheelbase leaves the links alone. Measure yours.'],
  'shock.size':['Shock size','The size a shock is sold by is its extended length, eye to eye. Picking one fills the short and long lengths from common listings (with Undo): 90 and 100 are measured, 70, 80, 95 and 110 are estimates. Measure yours. Typed: the lengths match none of the sizes.']
});
let tab='front';
let focusSel=null;
const SKEY='linkgeo-setups-v1',CKEY='linkgeo-compare-v1';
function loadSetups(){try{const a=JSON.parse(K.store.get(SKEY)||'[]');return Array.isArray(a)?a.filter(s=>s&&s.id&&s.data):[];}catch(e){return [];}} // v0.16.0: the same keys as the standalone page, through the shell
function saveSetups(){K.store.set(SKEY,JSON.stringify(setups));}
let setups=loadSetups();
let compareId=K.store.get(CKEY)||null;
if(!setups.some(s=>s.id===compareId))compareId=null;
function updateMeasure(){
  $("measureFig").innerHTML=measureSVG(focusSel);
  $("measureCap").innerHTML=focusSel
    ?capFor(focusSel)+sensLine(focusSel)
    :'Click into any link field below to see exactly what it measures. The main drawing marks it too. The rear axle is shown; the front is the same, mirrored.';
}

let simCache={key:'',C:null,S:null,sens:null};
function getSims(){
  const k=JSON.stringify(geomOf(state))+'|'+hv();
  if(simCache.key!==k){const r=simsNow();simCache={key:k,C:r.C,S:r.S,H:r.H,sens:null};}
  return simCache;
}
/* the sensitivity table re-solves the suspension many times, so it waits until input settles */
let sensTimer=null;
function withSens(fn){
  if(simCache.sens){fn();return;}
  clearTimeout(sensTimer);
  sensTimer=setTimeout(()=>{if(!simCache.sens)simCache.sens={front:sensFor('front'),rear:sensFor('rear')};fn();updateMeasure();},150);
}
let bCache={key:'',val:null};
function getB(){
  const sp=setups.find(s=>s.id===compareId);if(!sp)return null;
  const k=JSON.stringify(sp.data)+'|'+hv();
  if(bCache.key!==k){const st=merge(DEFAULT,sp.data);st.flex=0;st.heave=hv();const r=withState(st,simsNow);bCache={key:k,val:{st,C:r.C,S:r.S,H:r.H}};}
  bCache.val.setup=sp;
  return bCache.val;
}
/* ---------- drawing ---------- */
let HANDLES=[],layoutLock=null,dragH=null,G=null,dragRAF=0;
const wrap=$("drawing");
const svg=$("dv");

function draw(){
  const S=state,R=S.tireD/2,wb=S.wb,flex=S.flex;
  const {C,S:SIM}=getSims();
  const B=getB();
  const keys=['rear','front'];
  const F={rear:atFlex(SIM.rear,flex),front:atFlex(SIM.front,flex)};
  const flexed=flex!==0||hv()!==0;

  const capLo=-R-wb, capHi=wb+R+wb;
  const xs=[-R-10,wb+R+10];
  keys.forEach(k=>{const c=C[k];[c.lower,c.upper].forEach(l=>xs.push(l.A.x,l.F.x));[c.L,c.U].forEach(p=>{if(!p.inf&&p.x>capLo&&p.x<capHi)xs.push(p.x);});});
  if(B)keys.forEach(kk=>{const c=B.C[kk];[c.lower,c.upper].forEach(l=>xs.push(l.A.x,l.F.x));});
  const xmin=layoutLock?layoutLock.xmin:Math.max(Math.min(...xs)-30,capLo), xmax=layoutLock?layoutLock.xmax:Math.min(Math.max(...xs)+30,capHi);
  const W=xmax-xmin;
  const pxW=wrap.clientWidth||600;
  const k=W/pxW;
  const fs=12*k, sw=1.4*k;
  const inX=x=>x>=xmin&&x<=xmax;
  const ghostDash=`${+(10*k).toFixed(2)} ${+(5*k).toFixed(2)}`;
  const BF=B?{rear:atFlex(B.S.rear,flex),front:atFlex(B.S.front,flex)}:null;

  const halfY=S.track/2+S.tireW/2+16+fs*1.8;
  const zs=[S.tireD+Math.max(0,hv())+R*Math.sin(Math.abs(flex)/DEG)*S.track/S.tireD,S.cg>0?S.cg:0];
  keys.forEach(kk=>{const sh=S[kk].shock;zs.push(sh.fr.z,sh.ax.z);});
  keys.forEach(kk=>{const c=C[kk];[c.lower,c.upper].forEach(l=>zs.push(l.A.z,l.F.z));[c.L,c.U].forEach(p=>{if(!p.inf&&inX(p.x))zs.push(p.z);});if(c.rc!=null)zs.push(c.rc);});
  const zmax=layoutLock?layoutLock.zmax:Math.min(Math.max(...zs),S.tireD*2.5)+fs*2.4;
  const zmin=layoutLock?layoutLock.zmin:-Math.max(8,fs*0.8)-(flexed?S.track/2*Math.sin(Math.abs(flex)/DEG)*0.6:0);
  const gap=fs*2.2;
  const sideTop=halfY+gap;
  const sz=z=>sideTop+(zmax-z);
  const sideBot=sz(zmin);
  // end views (looking forward from behind), rear on the left, front on the right
  const hwE=S.track/2+S.tireW/2+12;
  const ke=Math.min(1,(W/4-fs*0.5)/hwE);
  const endTop=sideBot+gap, endBot=endTop+(zmax-zmin)*ke+fs*0.6;
  const ecx={rear:xmin+W*0.25,front:xmin+W*0.75};
  G={xmin,xmax,W,zmax,zmin,sideTop,endTop0:endTop+fs*0.6,ke,ecx};
  // drag handles: every rod end and shock eye, at its ride-height position
  HANDLES=[];
  const canDrag=!flexed;
  const addH=(view,h,x,y)=>{if(!canDrag)return '';HANDLES.push(Object.assign({},h,{view}));return `<circle class="hdl" cx="${+x.toFixed(2)}" cy="${+y.toFixed(2)}" r="${+(11*k).toFixed(2)}" data-h="${HANDLES.length-1}"/>`;};
  const mounts=kk=>{
    const out=[],asym=isAsym(kk);
    SIM[kk].links.forEach(l=>{const grp=l.lk==='panhard'?'panhard':l.side===0?'upper3':(l.side<0&&asym?l.lk+'R':l.lk),signed=l.side===0;
      out.push({key:kk,grp,end:'ax',side:l.side,signed,P:l.A},{key:kk,grp,end:'fr',side:l.side,signed,P:l.F});});
    shocksFor(kk).forEach(sh=>out.push({key:kk,grp:'shock',end:'ax',side:sh.side,signed:false,P:sh.A},{key:kk,grp:'shock',end:'fr',side:sh.side,signed:false,P:sh.F}));
    return out;
  };

  svg.setAttribute('viewBox',`${xmin.toFixed(2)} ${(-halfY).toFixed(2)} ${W.toFixed(2)} ${(endBot+halfY).toFixed(2)}`);
  $("lgP").hidden=!(is3('front')||is3('rear'));

  const n=v=>+v.toFixed(2);
  const dashed=`${n(6*k)} ${n(4*k)}`, dotted=`${n(0.5*k)} ${n(4*k)}`, dashdot=`${n(14*k)} ${n(4*k)} ${n(2*k)} ${n(4*k)}`;
  const line=(x1,y1,x2,y2,cls,w,dash)=>`<line x1="${n(x1)}" y1="${n(y1)}" x2="${n(x2)}" y2="${n(y2)}" class="${cls}" stroke-width="${n(w)}"${dash?` stroke-dasharray="${dash}"`:''} stroke-linecap="round"/>`;
  const text=(x,y,s,cls,anchor)=>`<text x="${n(x)}" y="${n(y)}" font-size="${n(fs)}" stroke-width="${n(3*k)}" text-anchor="${anchor||'start'}" class="${cls||''}">${s}</text>`;
  const dot=(x,y,cls)=>cls==='c-lower'?`<rect x="${n(x-2.7*k)}" y="${n(y-2.7*k)}" width="${n(5.4*k)}" height="${n(5.4*k)}" class="f-sheet ${cls}" stroke-width="${n(sw)}"/>`:`<circle cx="${n(x)}" cy="${n(y)}" r="${n(2.8*k)}" class="f-sheet ${cls}" stroke-width="${n(sw)}"/>`;
  const ring=(x,y)=>`<circle cx="${n(x)}" cy="${n(y)}" r="${n(8*k)}" class="f-none c-ink" stroke-width="${n(2.2*k)}" stroke-dasharray="${n(3*k)} ${n(2*k)}"/>`;
  const poly=(pts,cls,w)=>`<polygon points="${pts.map(p=>n(p[0])+','+n(p[1])).join(' ')}" class="${cls}" stroke-width="${n(w)}" stroke-linejoin="round"/>`;
  const marker=(x,y,isUpper)=>isUpper
    ?`<circle cx="${n(x)}" cy="${n(y)}" r="${n(4.6*k)}" class="f-sheet c-upper" stroke-width="${n(sw*1.3)}"/>`
    :`<rect x="${n(x-4*k)}" y="${n(y-4*k)}" width="${n(8*k)}" height="${n(8*k)}" class="f-sheet c-lower" stroke-width="${n(sw*1.3)}"/>`;
  const names={rear:{U:'Ur',L:'Lr'},front:{U:'Uf',L:'Lf'}};
  const limit=S.limit;

  let o='';
  o+=`<defs><clipPath id="ge-cpT"><rect x="${n(xmin)}" y="${n(-halfY)}" width="${n(W)}" height="${n(2*halfY)}"/></clipPath><clipPath id="ge-cpS"><rect x="${n(xmin)}" y="${n(sideTop)}" width="${n(W)}" height="${n(sideBot-sideTop)}"/></clipPath></defs>`;

  for(let x=Math.ceil(xmin/50)*50;x<=xmax;x+=50){o+=line(x,-halfY,x,halfY,'c-grid',k);o+=line(x,sideTop,x,sideBot,'c-grid',k);}
  for(let y=-Math.floor(halfY/50)*50;y<=halfY;y+=50)o+=line(xmin,y,xmax,y,'c-grid',k);
  for(let z=Math.ceil(zmin/50)*50;z<=zmax;z+=50)o+=line(xmin,sz(z),xmax,sz(z),'c-grid',k);
  [0,wb].forEach(a=>{o+=`<g class="faint">${line(a,-halfY,a,sideBot,'c-muted',k,dashdot)}</g>`;});
  keys.forEach(kk=>{const c=C[kk];[[c.U,'c-upper'],[c.L,'c-lower']].forEach(([p,cls])=>{if(!p.inf&&inX(p.x)&&p.z<=zmax)o+=`<g class="faint">${line(p.x,halfY,p.x,sz(p.z),cls,k,dotted)}</g>`;});});

  const allF=[];keys.forEach(kk=>{const c=C[kk];allF.push(c.lower.F,c.upper.F);if(c.pan)allF.push(c.pan.F);});
  const fxMin=Math.min(...allF.map(p=>p.x))-14, fxMax=Math.max(...allF.map(p=>p.x))+14;
  const fyMax=Math.max(...allF.map(p=>Math.abs(p.y)))+6;
  const fzMin=Math.min(...allF.map(p=>p.z))-6, fzMax=Math.max(...allF.map(p=>p.z))+6;
  const constructOp=flexed?0.3:1;

  // ---------- top view ----------
  let t='';
  t+=`<rect x="${n(fxMin)}" y="${n(-fyMax)}" width="${n(fxMax-fxMin)}" height="${n(2*fyMax)}" rx="${n(3*k)}" class="f-chassis"/>`;
  t+=`<g class="faint">${line(xmin,0,xmax,0,'c-muted',k,dashdot)}</g>`;
  keys.forEach(kk=>{
    const a=axX(kk), m=F[kk].m, P=m?m.T.p:(p=>p);
    [1,-1].forEach(s=>{
      const yc=s*S.track/2,hw=S.tireW/2;
      const pts=[[a-R,yc-hw],[a+R,yc-hw],[a+R,yc+hw],[a-R,yc+hw]].map(([x,y])=>{const p=P({x,y,z:R});return [p.x,-p.y];});
      t+=poly(pts,'f-tire c-muted',sw*0.8);
    });
    const e1=P({x:a,y:S.track/2-S.tireW/2,z:R}),e2=P({x:a,y:-(S.track/2-S.tireW/2),z:R});
    t+=line(e1.x,-e1.y,e2.x,-e2.y,'c-ink',sw*2.4);
  });
  let cons='';
  keys.forEach(kk=>{const c=C[kk];
    [[c.lower,c.L,'c-lower'],[c.upper,c.U,'c-upper']].forEach(([l,p,cls])=>{
      if(!p.inf)[1,-1].forEach(s=>{cons+=`<g class="ext">${line(l.A.x,-s*l.A.y,p.x,0,cls,sw*0.9,dashed)}</g>`;});
    });
    if(c.m!=null){
      const span=[c.a];[c.L,c.U].forEach(p=>{if(!p.inf)span.push(Math.max(xmin,Math.min(xmax,p.x)));});
      cons+=line(Math.min(...span),0,Math.max(...span),0,'c-axis',sw*1.3);
    }
    [['U',c.U,true],['L',c.L,false]].forEach(([nm,p,isU])=>{
      if(!p.inf&&inX(p.x)){
        cons+=marker(p.x,0,isU);
        cons+=text(p.x,isU?-fs*0.75:fs*1.45,names[kk][nm],isU?'t-upper':'t-lower','middle');
      }
    });
  });
  if(flexed){
    keys.forEach(kk=>{SIM[kk].links.forEach(l=>{cons+=line(l.A.x,-l.A.y,l.F.x,-l.F.y,clsOf(l),sw);});});
  }
  t+=`<g opacity="${constructOp}">${cons}</g>`;
  if(B)keys.forEach(kk=>{const sim=B.S[kk],m=BF[kk].m;
    sim.links.forEach((l,i)=>{const A=m?m.At[i]:l.A;t+=line(A.x,-A.y,l.F.x,-l.F.y,'c-muted',sw*1.8,ghostDash);});
  });
  const shockLine=(x1,y1,x2,y2)=>line(x1,y1,x2,y2,'c-shock',sw*3.4)+`<circle cx="${n(x1)}" cy="${n(y1)}" r="${n(2.4*k)}" class="f-sheet c-shock" stroke-width="${n(sw)}"/><circle cx="${n(x2)}" cy="${n(y2)}" r="${n(2.4*k)}" class="f-sheet c-shock" stroke-width="${n(sw)}"/>`;
  keys.forEach(kk=>{const m=F[kk].m;if(!m)return;
    m.shocks.forEach(sh=>{t+=shockLine(sh.A.x,-sh.A.y,sh.F.x,-sh.F.y);if(sh.st)t+=ring(sh.A.x,-sh.A.y);});
  });
  keys.forEach(kk=>{const sim=SIM[kk],m=F[kk].m;
    sim.links.forEach((l,i)=>{
      const cls=clsOf(l);
      const A=m?m.At[i]:l.A;
      t+=line(A.x,-A.y,l.F.x,-l.F.y,cls,sw*2.2);
      t+=dot(A.x,-A.y,cls)+dot(l.F.x,-l.F.y,cls);
    });
    if(m)m.ends.forEach(e=>{if(e.ang>limit){const P=e.end==='frame'?sim.links[e.i].F:m.At[e.i];t+=ring(P.x,-P.y);}});
  });
  // highlight the field being edited, at its ride-height position
  let fP=null,fVal=null,fA=0;
  const fRing=(x,y)=>`<circle cx="${n(x)}" cy="${n(y)}" r="${n(8.5*k)}" class="f-none c-ink" stroke-width="${n(2.2*k)}"/>`;
  const fDim=(x1,y1,x2,y2)=>line(x1,y1,x2,y2,'c-ink',sw*1.5)+`<circle cx="${n(x1)}" cy="${n(y1)}" r="${n(2.6*k)}" class="f-ink"/><circle cx="${n(x2)}" cy="${n(y2)}" r="${n(2.6*k)}" class="f-ink"/>`;
  if(focusSel&&C[focusSel.key]){
    const fk=focusSel.key;
    if(focusSel.lk==='shock'){const sh=withState(state,()=>shocksFor(fk))[0];fP=focusSel.end==='ax'?sh.A:sh.F;}
    else{const [nm,sd]={lower:['lower',1],lowerR:['lower',-1],upper:['upper',1],upperR:['upper',-1],upper3:['upper',0],panhard:['panhard',0]}[focusSel.lk]||[];
      const l=SIM[fk].links.find(x=>x.lk===nm&&x.side===sd);if(l)fP=focusSel.end==='ax'?l.A:l.F;}
    fA=axX(fk);
  }
  if(fP){
    fVal=getPath(`${focusSel.key}.${focusSel.lk}.${focusSel.end}.${focusSel.dim}`);
    t+=fRing(fP.x,-fP.y);
    if(focusSel.dim==='u'){t+=fDim(fA,-fP.y,fP.x,-fP.y)+text((fA+fP.x)/2,-fP.y-fs*0.8,`Inboard ${fVal} mm`,'','middle');}
    if(focusSel.dim==='y'){t+=fDim(fP.x,0,fP.x,-fP.y)+text(fP.x+fs*0.6,-fP.y/2+fs*0.35,`${signedLk(focusSel.lk)?'Offset':'Half-spacing'} ${fVal} mm`,'','start');}
  }
  keys.forEach(kk=>mounts(kk).forEach(mt=>{t+=addH('top',mt,mt.P.x,-mt.P.y);}));
  o+=`<g clip-path="url(#ge-cpT)">${t}</g>`;

  let offL=0,offR=0;
  keys.forEach(kk=>{const c=C[kk];
    [['U',c.U,true],['L',c.L,false]].forEach(([nm,p,isU])=>{
      if(!p.inf&&!inX(p.x)){
        const dd=(p.x-c.a)*c.d;
        const label=`${names[kk][nm]} ${f0(Math.abs(dd))} mm ${dd>=0?'inboard':'outboard'}`;
        const left=p.x<xmin;
        const row=left?offL++:offR++;
        const y=-halfY+fs*(2.6+row*1.25);
        o+=`<g opacity="${constructOp}">${text(left?xmin+fs*0.6:xmax-fs*0.6,y,left?'◂ '+label:label+' ▸',isU?'t-upper':'t-lower',left?'start':'end')}</g>`;
      }
    });
  });

  // ---------- side view ----------
  let s='';
  s+=`<rect x="${n(fxMin)}" y="${n(sz(fzMax))}" width="${n(fxMax-fxMin)}" height="${n(sz(fzMin)-sz(fzMax))}" rx="${n(3*k)}" class="f-chassis"/>`;
  s+=line(xmin,sz(hv()),xmax,sz(hv()),'c-muted',sw);
  keys.forEach(kk=>{
    const m=F[kk].m, a=axX(kk);
    const wl=m?m.wl:{x:a,z:R}, wr=m?m.wr:{x:a,z:R};
    if(flexed)s+=`<g class="faint"><circle cx="${n(wr.x)}" cy="${n(sz(wr.z))}" r="${n(R)}" class="f-none c-muted" stroke-width="${n(sw*0.8)}" stroke-dasharray="${dashed}"/></g>`;
    s+=`<circle cx="${n(wl.x)}" cy="${n(sz(wl.z))}" r="${n(R)}" class="f-tire c-muted" stroke-width="${n(sw*0.8)}"/>`;
    s+=`<circle cx="${n(wl.x)}" cy="${n(sz(wl.z))}" r="${n(R*0.5)}" class="f-none c-line" stroke-width="${n(sw*0.8)}"/>`;
    s+=`<circle cx="${n(a)}" cy="${n(sz(R))}" r="${n(3*k)}" class="f-ink"/>`;
  });
  if(S.cg>0){
    s+=`<g class="ext">${line(xmin,sz(S.cg),xmax,sz(S.cg),'c-muted',sw,dashed)}</g>`;
    s+=text(xmax-fs*0.6,sz(S.cg)-fs*0.4,`CG ${f0(S.cg)}`,'muted','end');
  }
  let scons='';
  keys.forEach(kk=>{const c=C[kk];
    [[c.lower,c.L,'c-lower'],[c.upper,c.U,'c-upper']].forEach(([l,p,cls])=>{
      if(!p.inf&&hv()===0)scons+=`<g class="ext">${line(l.A.x,sz(l.A.z),p.x,sz(p.z),cls,sw*0.9,dashed)}</g>`; // v2: ride-height points, hidden at bump / droop
    });
    if(c.m!=null){
      const zAt=x=>c.rc+c.m*(x-c.a);
      scons+=`<g class="faint">${line(xmin,sz(zAt(xmin)),xmax,sz(zAt(xmax)),'c-axis',sw)}</g>`;
      const span=[c.a];[c.L,c.U].forEach(p=>{if(!p.inf)span.push(Math.max(xmin,Math.min(xmax,p.x)));});
      const x1=Math.min(...span),x2=Math.max(...span);
      scons+=line(x1,sz(zAt(x1)),x2,sz(zAt(x2)),'c-axis',sw*1.6);
    }
    [['U',c.U,true],['L',c.L,false]].forEach(([nm,p,isU])=>{
      if(!p.inf&&inX(p.x)&&hv()===0){
        scons+=marker(p.x,sz(p.z),isU);
        scons+=text(p.x+fs*0.55,sz(p.z)+(isU?-fs*0.45:fs*1.15),names[kk][nm],isU?'t-upper':'t-lower','start');
      }
    });
    if(flexed)[[c.lower,'c-lower'],[c.upper,'c-upper']].forEach(([l,cls])=>{scons+=line(l.A.x,sz(l.A.z),l.F.x,sz(l.F.z),cls,sw);});
  });
  if(C.rear.rc!=null&&C.front.rc!=null)scons+=line(0,sz(C.rear.rc),wb,sz(C.front.rc),'c-ink',sw*1.2,dotted);
  // anti-squat construction at ride height: contact patch -> instant center -> other axle
  keys.forEach(kk=>{
    const m0=SIM[kk].res[0];if(!m0||m0.asL.slope==null)return;
    const A=m0.asL,zEnd=A.cz+A.slope*(m0.xo-A.cx);
    scons+=line(A.cx,sz(A.cz),m0.xo,sz(zEnd),'c-as',sw*1.3);
    if(A.ic&&inX(A.ic.x)&&A.ic.z<zmax&&A.ic.z>zmin){
      scons+=`<circle cx="${n(A.ic.x)}" cy="${n(sz(A.ic.z))}" r="${n(3.6*k)}" class="f-sheet c-as" stroke-width="${n(sw*1.3)}"/>`;
      scons+=text(A.ic.x,sz(A.ic.z)+fs*1.35,`IC ${kk==='front'?'f':'r'}`,'t-as','middle');
    }
    if(A.pct!=null){
      const zl=Math.max(zmin+fs*0.5,Math.min(zmax-fs*0.5,zEnd));
      scons+=text(m0.xo+(kk==='front'?fs*0.5:-fs*0.5),sz(zl)-fs*0.45,`${kk==='front'?'Anti-lift':'Anti-squat'} ${f0(A.pct)}%`,'t-as',kk==='front'?'start':'end');
    }
  });
  s+=`<g opacity="${constructOp}">${scons}</g>`;
  if(B)keys.forEach(kk=>{const sim=B.S[kk],m=BF[kk].m,c=B.C[kk];
    sim.links.forEach((l,i)=>{if(l.side<0)return;const A=m?m.At[i]:l.A;s+=line(A.x,sz(A.z),l.F.x,sz(l.F.z),'c-muted',sw*1.8,ghostDash);});
    if(c.rc!=null){s+=`<circle cx="${n(c.a)}" cy="${n(sz(c.rc))}" r="${n(4*k)}" class="f-sheet c-muted" stroke-width="${n(sw*1.3)}"/>`;s+=text(c.a-fs*0.6,sz(c.rc)+fs*0.35,'B','muted','end');}
  });
  keys.forEach(kk=>{const m=F[kk].m;if(!m)return;
    m.shocks.forEach(sh=>{const seg=shockLine(sh.A.x,sz(sh.A.z),sh.F.x,sz(sh.F.z));s+=sh.side<0?(flexed?`<g class="faint">${seg}</g>`:''):seg;if(sh.st&&sh.side>0)s+=ring(sh.A.x,sz(sh.A.z));});
  });
  keys.forEach(kk=>{const sim=SIM[kk],m=F[kk].m;
    // right side first (behind), then left side in front
    [-1,1].forEach(side=>{
      sim.links.forEach((l,i)=>{
        if((l.side<0)!==(side<0))return;
        const cls=clsOf(l);
        const A=m?m.At[i]:l.A;
        const seg=line(A.x,sz(A.z),l.F.x,sz(l.F.z),cls,sw*2.2)+dot(A.x,sz(A.z),cls)+dot(l.F.x,sz(l.F.z),cls);
        s+=side<0&&flexed?`<g class="faint">${seg}</g>`:(side<0?'':seg);
      });
    });
    if(m)m.ends.forEach(e=>{if(e.ang>limit&&e.side>=0){const P=e.end==='frame'?sim.links[e.i].F:m.At[e.i];s+=ring(P.x,sz(P.z));}});
  });
  keys.forEach(kk=>{const c=C[kk];
    if(c.rc!=null){
      const y=sz(c.rc),r=5*k;
      s+=`<g opacity="${constructOp}"><circle cx="${n(c.a)}" cy="${n(y)}" r="${n(r)}" class="f-sheet c-axis" stroke-width="${n(sw*1.4)}"/>`;
      s+=line(c.a-r*1.9,y,c.a+r*1.9,y,'c-axis',sw)+line(c.a,y-r*1.9,c.a,y+r*1.9,'c-axis',sw);
      s+=text(c.a,y-fs*0.95,`RC ${f1(c.rc-hv())}`,'t-axis','middle')+'</g>';
    }
  });
  if(fP){
    s+=fRing(fP.x,sz(fP.z));
    if(focusSel.dim==='z')s+=fDim(fP.x,sz(0),fP.x,sz(fP.z))+text(fP.x+fs*0.6,sz(fP.z/2)+fs*0.35,`Height ${fVal} mm`,'','start');
  }
  keys.forEach(kk=>mounts(kk).forEach(mt=>{if(mt.side>=0)s+=addH('side',mt,mt.P.x,sz(mt.P.z));}));
  o+=`<g clip-path="url(#ge-cpS)">${s}</g>`;

  // ---------- end views ----------
  let ev='';
  const ey=z=>endTop+fs*0.6+(zmax-z)*ke;
  ev+=line(xmin,ey(hv()),xmax,ey(hv()),'c-muted',sw);
  if(S.cg>0)ev+=`<g class="ext">${line(xmin,ey(S.cg),xmax,ey(S.cg),'c-muted',sw,dashed)}</g>`;
  ev+=line(xmin+W/2,endTop,xmin+W/2,endBot,'c-line',k);
  keys.forEach(kk=>{
    const cx=ecx[kk],ex=Y=>cx-Y*ke,m=F[kk].m,sim=SIM[kk],c=C[kk],a=axX(kk);
    const P=m?m.T.p:(p=>p);
    ev+=`<rect x="${n(ex(fyMax))}" y="${n(ey(fzMax))}" width="${n(2*fyMax*ke)}" height="${n((fzMax-fzMin)*ke)}" rx="${n(3*k)}" class="f-chassis"/>`;
    ev+=`<g class="faint">${line(cx,ey(0),cx,ey(zmax),'c-muted',k,dashdot)}</g>`;
    [1,-1].forEach(sd=>{
      const yc=sd*S.track/2,hw=S.tireW/2;
      const pts=[[yc-hw,0],[yc+hw,0],[yc+hw,S.tireD],[yc-hw,S.tireD]].map(([y,z])=>{const p=P({x:a,y,z});return [ex(p.y),ey(p.z)];});
      ev+=poly(pts,'f-tire c-muted',sw*0.8);
    });
    const wl=m?m.wl:{y:S.track/2,z:R},wr=m?m.wr:{y:-S.track/2,z:R};
    ev+=line(ex(wl.y),ey(wl.z),ex(wr.y),ey(wr.z),'c-ink',sw*2.4);
    if(m)m.shocks.forEach(sh=>{ev+=shockLine(ex(sh.A.y),ey(sh.A.z),ex(sh.F.y),ey(sh.F.z));if(sh.st)ev+=ring(ex(sh.A.y),ey(sh.A.z));});
    sim.links.forEach((l,i)=>{const A=m?m.At[i]:l.A,cls=clsOf(l);
      ev+=line(ex(A.y),ey(A.z),ex(l.F.y),ey(l.F.z),cls,sw*(l.lk==='panhard'?2.4:1.8))+dot(ex(A.y),ey(A.z),cls)+dot(ex(l.F.y),ey(l.F.z),cls);});
    if(m)m.ends.forEach(e=>{if(e.ang>limit){const Q=e.end==='frame'?sim.links[e.i].F:m.At[e.i];ev+=ring(ex(Q.y),ey(Q.z));}});
    if(c.rc!=null){
      const y=ey(c.rc),x=ex(c.yoff||0),r=5*k;
      ev+=`<g opacity="${constructOp}"><circle cx="${n(x)}" cy="${n(y)}" r="${n(r)}" class="f-sheet c-axis" stroke-width="${n(sw*1.4)}"/>`+line(x-r*1.9,y,x+r*1.9,y,'c-axis',sw)+line(x,y-r*1.9,x,y+r*1.9,'c-axis',sw)+text(x+r*2.2,y-fs*0.5,`RC ${f1(c.rc-hv())}`,'t-axis','start')+'</g>';
    }
    ev+=text(cx,endTop+fs*1.25,`${NAMES[kk]} axle${is3(kk)?', 3-link':''}`,'muted','middle');
    mounts(kk).forEach(mt=>{ev+=addH('end',mt,ex(mt.P.y),ey(mt.P.z));});
  });
  o+=`<defs><clipPath id="ge-cpE"><rect x="${n(xmin)}" y="${n(endTop)}" width="${n(W)}" height="${n(endBot-endTop)}"/></clipPath></defs><g clip-path="url(#ge-cpE)">${ev}</g>`;
  o+=`<rect x="${n(xmin)}" y="${n(endTop)}" width="${n(W)}" height="${n(endBot-endTop)}" class="f-none c-line" stroke-width="${n(k)}"/>`;
  o+=text(xmin+fs*0.6,endTop+fs*1.25,'End views, looking forward','muted');

  o+=`<rect x="${n(xmin)}" y="${n(-halfY)}" width="${n(W)}" height="${n(2*halfY)}" class="f-none c-line" stroke-width="${n(k)}"/>`;
  o+=`<rect x="${n(xmin)}" y="${n(sideTop)}" width="${n(W)}" height="${n(sideBot-sideTop)}" class="f-none c-line" stroke-width="${n(k)}"/>`;
  o+=text(xmin+fs*0.6,-halfY+fs*1.25,'Top view, looking down, front to the right','muted');
  o+=text(xmin+fs*0.6,sideTop+fs*1.25,flexed?'Side view, front to the right (left-side links in front, right side faint)':'Side view, front to the right (left-side links in front)','muted');

  svg.innerHTML=o;
  renderHeat(SIM);
  $("dragHint").textContent=canDrag?'Drag any rod end or shock eye to move it. Each view moves the two directions it shows.':'Centre the articulation and bump sliders to drag mounts; they are entered at ride height.';
  renderAB(B);
  renderResults(C,SIM);
  renderFlex(SIM,F);
  if(state.view==='simple'){withSens(renderReport);}
  else{withSens(renderSens);renderCharts(SIM,B);renderBuild();}
  updateFlexLabel();
  updateMeasure();
}

/* ---------- A/B comparison ---------- */
const sgn1=v=>v>0?'+':v<0?'−':'';
const f2=v=>{const r=Math.round(v*100)/100;return (Object.is(r,-0)?0:r).toFixed(2);};
function abMetrics(S,C,limit){
  const o={};
  ['front','rear'].forEach(k=>{const r=S[k].res;
    o[k]={rc:C[k].rc!=null?C[k].rc-hv():null,steer10:r[10]?r[10].effect:null,as0:r[0]?r[0].asAvg:null,shift30:r[30]?Math.abs(r[30].ty):null,rod30:r[30]?r[30].worst.ang:null,
      bind:scanLimit(S[k],bindTest(limit)),shock:scanLimit(S[k],shockTest),touch:scanLimit(S[k],touchTest)};
  });
  return o;
}
const limDelta=(a,b)=>{const na=limNum(a),nb=limNum(b);if(na==null||nb==null)return '';if(na===nb)return 'Same';
  if(na>RANGE)return 'A is clear through the range';if(nb>RANGE)return 'B is clear through the range';
  return delta(-(na-nb),0.5,v=>String(v),'°','more flex','less flex');};
const delta=(x,eps,fmt,unit,better,worse)=>Math.abs(x)<eps?'Same':`${sgn1(x)}${fmt(Math.abs(x))}${unit}${better?`, ${x<0?better:worse}`:''}`;
const AB_ROWS=[
  {k:'rc',label:'Roll centre height',f:v=>`${f1(v)} mm`,d:(a,b)=>delta(a-b,0.05,f1,' mm')},
  {k:'steer10',label:'Roll steer at 10° flex',f:v=>`${f2(Math.abs(v))}°`,d:(a,b)=>delta(Math.abs(a)-Math.abs(b),0.005,f2,'°','closer to neutral','farther from neutral')},
  {k:'as0',label:'Anti-squat',f:v=>`${f1(v)}%`,d:(a,b)=>delta(a-b,0.05,f1,' points')},
  {k:'shift30',label:'Side shift at 30° flex',f:v=>`${f1(v)} mm`,d:(a,b)=>delta(a-b,0.05,f1,' mm','less shift','more shift')},
  {k:'rod30',label:'Worst rod end at 30° flex',f:v=>`${f1(v)}°`,d:(a,b)=>delta(a-b,0.05,f1,'°','less tilt','more tilt')},
  {k:'bind',label:'Flex before rod-end bind',f:limTxt,d:limDelta},
  {k:'shock',label:'Flex the shocks allow',f:limTxt,d:limDelta},
  {k:'touch',label:'Flex before a link touches a tire',f:limTxt,d:limDelta}
];
function renderAB(B){
  const blk=$("abBlock");
  $("lgB").hidden=!B;
  $("clB").hidden=!B;
  $("abNote").textContent=B?'B is drawn as grey dashed links.':'';
  if(!B){blk.hidden=true;return;}
  blk.hidden=false;
  $("abName").textContent=B.setup.name;
  const {C,S}=getSims();
  const A=abMetrics(S,C,state.limit),Bm=abMetrics(B.S,B.C,B.st.limit);
  let h='<table class="res"><thead><tr><th></th><th scope="col">Front</th><th scope="col">Rear</th></tr></thead><tbody>';
  AB_ROWS.forEach(r=>{
    h+=`<tr><th scope="row">${r.label}</th>`+['front','rear'].map(k=>{
      const a=A[k][r.k],b=Bm[k][r.k];
      if(a==null||b==null)return '<td>–</td>';
      return `<td>A ${r.f(a)}<span class="sub">B ${r.f(b)}</span><span class="sub">${r.d(a,b)}</span></td>`;
    }).join('')+'</tr>';
  });
  $("abResults").innerHTML=h+'</tbody></table>';
}

/* ---------- sensitivity ---------- */
const SENS_M=[
  {k:'rc',label:'Roll centre height',goal:null,now:v=>`${f1(v)} mm`,unit:' mm',fmt:f1},
  {k:'steer10',label:'Roll steer at 10° flex',goal:'zero',now:v=>`${f2(Math.abs(v))}°`,unit:'°',fmt:f2},
  {k:'as0',label:'Anti-squat',goal:null,now:v=>`${f1(v)}%`,unit:' points',fmt:f1},
  {k:'rod30',label:'Worst rod end at 30° flex',goal:'min',now:v=>`${f1(v)}°`,unit:'°',fmt:f2}
];
const LKNAME={lower:'Lower link',lowerR:'Lower link (right)',upper:'Upper link',upperR:'Upper link (right)',upper3:'Upper link',panhard:'Panhard',shock:'Shock'};
const fieldName=(lk,end,key)=>`${(lk==='lower'||lk==='upper')&&key&&isAsym(key)?LKNAME[lk]+' (left)':LKNAME[lk]}, ${end==='ax'?'axle':'frame'} end`;
const verb=(dim,s,lk)=>dim==='u'?(s>0?'move inboard':'move outboard'):dim==='y'?(signedLk(lk)?(s>0?'move left':'move right'):(s>0?'widen':'narrow')):(s>0?'raise':'lower');
function sensCell(S,mt,key){
  if(!S||S.base[mt.k]==null)return '–';
  const b=S.base[mt.k];
  let goal=mt.goal;
  if(goal==='zero'&&Math.abs(b)<0.05)goal=null;
  const items=Object.entries(S.d).map(([p,r])=>({p,v:r[mt.k]})).filter(x=>x.v!=null&&Math.abs(x.v)>=0.002).sort((x,y)=>Math.abs(y.v)-Math.abs(x.v)).slice(0,3);
  if(!items.length)return `Now ${mt.now(b)}`;
  const li=items.map(x=>{
    const [lk,end,dim]=x.p.split('.');
    let s=1,res;
    if(goal==='zero'){s=x.v*b>0?-1:1;res=`${mt.fmt(Math.abs(x.v))}° closer to neutral`;}
    else if(goal==='min'){s=x.v>0?-1:1;res=`${mt.fmt(Math.abs(x.v))}° less tilt`;}
    else res=`${sgn1(x.v)}${mt.fmt(Math.abs(x.v))}${mt.unit}`;
    return `<li><b>${fieldName(lk,end,key)}</b>: ${verb(dim,s,lk)} 1 mm${dim==='y'&&!signedLk(lk)?' each side':''}, ${res}</li>`;
  }).join('');
  return `Now ${mt.now(b)}${mt.goal==='zero'&&!goal?' (neutral)':''}<ul class="lev">${li}</ul>`;
}
function renderSens(){
  const sens=simCache.sens||{};
  let h='<table class="res"><thead><tr><th></th><th scope="col">Front</th><th scope="col">Rear</th></tr></thead><tbody>';
  SENS_M.forEach(mt=>{h+=`<tr><th scope="row">${mt.label}</th><td>${sensCell(sens.front,mt,'front')}</td><td>${sensCell(sens.rear,mt,'rear')}</td></tr>`;});
  $("sensResults").innerHTML=h+'</tbody></table>';
}
function sensLine(sel){
  const S=simCache.sens&&simCache.sens[sel.key];if(!S)return '';
  const r=S.d[`${sel.lk}.${sel.end}.${sel.dim}`];if(!r)return '';
  const parts=[];
  const tiny=v=>v==null||Math.abs(v)<0.002;
  if(!tiny(r.rc))parts.push(`roll centre ${sgn1(r.rc)}${f1(Math.abs(r.rc))} mm`);
  if(!tiny(r.steer10)){const b=S.base.steer10;parts.push(b!=null&&Math.abs(b)>=0.05?`roll steer ${f2(Math.abs(r.steer10))}° ${r.steer10*b<0?'closer to':'farther from'} neutral`:`roll steer ${sgn1(r.steer10)}${f2(Math.abs(r.steer10))}°`);}
  if(!tiny(r.as0))parts.push(`anti-squat ${sgn1(r.as0)}${f1(Math.abs(r.as0))} points`);
  if(!tiny(r.rod30))parts.push(`rod end at 30° ${sgn1(r.rod30)}${f2(Math.abs(r.rod30))}°`);
  const what=sel.dim==='u'?'Moving this 1 mm inboard':sel.dim==='y'?(signedLk(sel.lk)?'Moving this 1 mm left':'Widening this 1 mm each side'):'Raising this 1 mm';
  return `<span class="sens"><b>${what} (${NAMES[sel.key].toLowerCase()}):</b> ${parts.length?parts.join(', '):'no measurable change'}.</span>`;
}

/* ---------- tables ---------- */
const hb=(key,label)=>`<span class="rh">${label}<button type="button" class="qtip" data-tip="${tipOf(key)}" aria-label="About ${label.toLowerCase()}">?</button></span>`;
function steerWords(effect,deg){
  if(Math.abs(effect)<0.05)return '';
  const lifted=deg>0?'left':'right';
  const towardLeft=effect>0;
  const toward=(towardLeft&&deg>0)||(!towardLeft&&deg<0);
  return `steers the truck ${towardLeft?'left':'right'}, ${toward?'toward':'away from'} the lifted ${lifted} tire`;
}
function renderResults(C,SIM){
  const cols=['front','rear'];
  const row=(key,label,fn)=>`<tr><th scope="row">${hb(key,label)}</th>${cols.map(k=>`<td>${fn(C[k],SIM[k])}</td>`).join('')}</tr>`;
  const meetTxt=(c,p)=>{
    if(p.inf)return 'Parallel<span class="sub">no convergence</span>';
    const dd=(p.x-c.a)*c.d;
    return `${f0(Math.abs(dd))} mm ${dd>=0?'inboard':'outboard'}<span class="sub">${f0(p.z)} mm high</span>`;
  };
  let h='<table class="res"><thead><tr><th></th><th scope="col">Front</th><th scope="col">Rear</th></tr></thead><tbody>';
  h+=row('rc','Roll centre height',c=>{
    if(c.rc==null)return '–';
    let sub='';
    if(state.cg>0){const df=c.rc-state.cg;sub=`<span class="sub">${f1(Math.abs(df))} mm ${df>=0?'above':'below'} CG</span>`;}
    return `<span class="big">${f1(c.rc-hv())} mm</span>${sub}`;
  });
  h+=row('axis','Roll axis angle',c=>{
    if(c.m==null)return '–';
    const deg=Math.atan(c.m)*DEG;
    if(Math.abs(deg)<0.05)return 'Level';
    return `${f1(Math.abs(deg))}°<span class="sub">${c.m*c.d>0?'rises':'falls'} toward chassis centre</span>`;
  });
  h+=row('steer','Roll steer',(c,sim)=>{
    const m=sim.res[10];
    if(!m)return '–';
    if(Math.abs(m.effect)<0.05)return 'Neutral<span class="sub">under 0.05° at 10° of flex</span>';
    return `${f1(Math.abs(m.effect))}° at 10° of flex<span class="sub">${steerWords(m.effect,10).replace('steers','turns')}</span>`;
  });
  h+=row('antisquat','Anti-squat',(c,sim)=>{
    const m=sim.res[0];
    if(!(state.cg>0))return '–<span class="sub">enter a CG height</span>';
    if(!m||m.asAvg==null)return '–';
    return `${f1(m.asAvg)}%<span class="sub">${c.key==='front'?'anti-lift':'anti-squat'}</span>`;
  });
  const UNEVEN='Uneven<span class="sub">left and right differ</span>';
  h+=row('meetL','Lowers meet',c=>c.asym?UNEVEN:meetTxt(c,c.L));
  const offTxt=y=>Math.abs(y)<0.05?'on centre':`${f1(Math.abs(y))} mm ${y>0?'left':'right'} of centre`;
  h+=row('meetU','Uppers meet',c=>c.three?`Single upper<span class="sub">${offTxt(c.upper.A.y)} at the axle</span>`:c.asym?UNEVEN:meetTxt(c,c.U));
  h+=row('triL','Lower triangulation',c=>c.triL==null?UNEVEN:`${f1(c.triL)}°`);
  h+=row('triU','Upper triangulation',c=>c.three?'Single upper':c.triU==null?UNEVEN:`${f1(c.triU)}°`);
  h+=row('lenL','Lower link length',c=>c.lenLR!=null?`L ${f1(c.lenL)}, R ${f1(c.lenLR)} mm`:`${f1(c.lenL)} mm`);
  h+=row('lenU','Upper link length',c=>c.lenUR!=null?`L ${f1(c.lenU)}, R ${f1(c.lenUR)} mm`:`${f1(c.lenU)} mm`);
  if(C.front.three||C.rear.three){
    h+=row('panhard','Panhard bar',c=>{
      if(!c.three)return '–';
      const A=c.pan.A,B=c.pan.F,dy=B.y-A.y,dz=B.z-A.z;
      const ang=Math.atan2(Math.abs(dz),Math.abs(dy))*DEG;
      let cross='';
      if(Math.abs(dy)>1e-6&&(A.y*B.y<=0)){const t=-A.y/dy;cross=`<span class="sub">crosses the middle ${f1(A.z+t*dz)} mm high</span>`;}
      else cross='<span class="sub">both ends on one side of centre</span>';
      return `${f1(c.lenP)} mm long<span class="sub">${Math.abs(ang)<0.05?'level':f1(ang)+'° from level'}</span>${cross}`;
    });
  }
  h+='</tbody></table>';
  if(C.front.rc!=null&&C.rear.rc!=null){
    const deg=Math.atan((C.front.rc-C.rear.rc)/state.wb)*DEG;
    h+=`<p class="overall">Chassis roll axis ${Math.abs(deg)<0.05?'is level':(deg>0?'rises ':'falls ')+f1(Math.abs(deg))+'° toward the front'}.</p>`;
  }
  const warns=[];
  cols.forEach(k=>{
    const c=C[k];
    if(c.problem)warns.push(`${NAMES[k]}: ${c.problem}`);
    if(c.rc!=null&&c.rc-hv()<0)warns.push(`${NAMES[k]}: the roll centre is below ground level.`);
    const m0=SIM[k].res[0];
    if(m0)m0.shocks.forEach(sh=>{if(sh.st&&sh.side>0)warns.push(`${NAMES[k]}: the shocks are already ${sh.st==='bottoms out'?'shorter than their compressed length':'longer than their extended length'} here (${f1(sh.len)} mm). Check the shock lengths and mount points.`);});
    if(m0&&m0.touch.length)warns.push(`${NAMES[k]}: a link passes through a tire here. Check the half-spacing and track width.`);
  });
  h+=warns.map(w=>`<p class="warn">${w}</p>`).join('');
  $("results").innerHTML=h;
  const hh=hv();
  $("rideTitle").textContent=hh?`At ${Math.abs(hh)} mm of ${hh>0?'bump':'droop'}`:'At ride height';
}
function renderFlex(SIM,F){
  const flex=state.flex,cols=['front','rear'];
  $("flexTitle").textContent=flex===0?'In flex':`At ${Math.abs(flex)}° of flex`;
  $("flexCap").textContent=flex===0
    ?'Move the articulation slider to see how each axle moves. At ride height everything below reads zero except rod-end angles, which start at whatever the triangulation gives them.'
    :`${flex>0?'Left':'Right'} tire up, axle centre held ${hv()?`at ${Math.abs(hv())} mm of ${hv()>0?'bump':'droop'}`:'at ride height'}, chassis fixed.`;
  const row=(key,label,fn)=>`<tr><th scope="row">${hb(key,label)}</th>${cols.map(k=>{const f=F[k];return `<td>${f.m?fn(f.m,f,k):'–'}</td>`;}).join('')}</tr>`;
  let h='<table class="res"><thead><tr><th></th><th scope="col">Front</th><th scope="col">Rear</th></tr></thead><tbody>';
  h+=row('fsteer','Axle steer',(m,f)=>{
    if(Math.abs(m.yaw)<0.05)return 'None';
    return `${f1(Math.abs(m.yaw))}°<span class="sub">${steerWords(m.effect,f.deg)}</span>`;
  });
  h+=row('shift','Side shift',m=>Math.abs(m.ty)<0.05?'None':`${f1(Math.abs(m.ty))} mm<span class="sub">toward the ${m.ty>0?'left':'right'}</span>`);
  h+=row('pinion','Pinion angle change',(m,f,k)=>{
    if(Math.abs(m.pitch)<0.05)return 'None';
    const up=k==='front'?m.pitch>0:m.pitch<0;
    return `${f1(Math.abs(m.pitch))}°<span class="sub">nose ${up?'up':'down'}</span>`;
  });
  const sgn=v=>(v>=0.05?'+':v<=-0.05?'−':'')+f1(Math.abs(v));
  h+=row('wbchg','Wheelbase change',m=>`L ${sgn(m.wbL)} mm, R ${sgn(m.wbR)} mm`);
  h+=row('antisquat','Anti-squat',(m,f,k)=>{
    if(m.asAvg==null)return state.cg>0?'–':'–<span class="sub">enter a CG height</span>';
    const base=SIM[k].res[0],d=base&&base.asAvg!=null?m.asAvg-base.asAvg:0;
    return `${f1(m.asAvg)}%<span class="sub">${Math.abs(d)<0.05?'no change':`${d>0?'+':'−'}${f1(Math.abs(d))} points from ride height`}</span><span class="sub">L ${f0(m.asL.pct)}%, R ${f0(m.asR.pct)}%</span>`;
  });
  h+=row('rodend','Worst rod end',m=>{
    const bad=m.worst.ang>state.limit;
    return `<span class="${bad?'bad':''}">${f1(m.worst.ang)}°</span><span class="sub">${endName(m.worst)}</span><span class="pill ${bad?'bind':'ok'}">${bad?'⚠ Past limit':'✓ Within limit'}</span>`;
  });
  h+=row('shocks','Shocks',(m,f,k)=>{
    const sk=state[k].shock,L=m.shocks.find(s=>s.side>0),R=m.shocks.find(s=>s.side<0),lim=scanLimit(SIM[k],shockTest);
    const bad=m.shocks.filter(s=>s.st);
    const st=bad.length?`<span class="pill bind">⚠ ${bad.map(s=>`${s.side>0?'left':'right'} ${s.st}`).join(', ')}</span>`:'<span class="pill ok">✓ Within travel</span>';
    return `L ${f1(L.len)}, R ${f1(R.len)} mm<span class="sub">travel ${f1(sk.min)} to ${f1(sk.max)} mm; allows ${limTxt(lim)}</span>${st}`;
  });
  h+=row('tire','Link-to-tire',(m,f,k)=>{
    const lim=scanLimit(SIM[k],touchTest);
    if(m.touch.length){const l=SIM[k].links[m.touch[0]];return `<span class="pill bind">⚠ ${l.lk}${l.side?` (${l.side>0?'left':'right'})`:''} touches</span>`;}
    return `Clear<span class="sub">${lim&&lim.at!=null?`first contact at ${lim.at}°`:'clear through the range'}</span>`;
  });
  h+=row('lock','Geometry limit',(m,f,k)=>{
    const sim=SIM[k],L=flex<0?sim.lock.neg:sim.lock.pos;
    if(f.locked)return `<span class="bad">Locks at ${L}°</span><span class="sub">showing ${L}°</span>`;
    return L==null?`Past ${RANGE}°`:`${L}°`;
  });
  h+='</tbody></table>';
  $("flexResults").innerHTML=h;
}

/* ---------- charts ---------- */
const chartState={};
function renderCharts(SIM,B){
  const xs=[];for(let d=-RANGE;d<=RANGE;d++)xs.push(d);
  const pick=(k,fn)=>xs.map(d=>SIM[k].res[d]?fn(SIM[k].res[d]):null);
  const gpick=(k,fn)=>xs.map(d=>B.S[k].res[d]?fn(B.S[k].res[d]):null);
  const ghost=fn=>B?{front:gpick('front',fn),rear:gpick('rear',fn)}:null;
  const rod={front:pick('front',m=>m.worst.ang),rear:pick('rear',m=>m.worst.ang)};
  const st={front:pick('front',m=>m.effect),rear:pick('rear',m=>m.effect)};
  const gRod=ghost(m=>m.worst.ang),gSt=ghost(m=>m.effect),gAs=ghost(m=>m.asAvg);
  const vals=a=>a.filter(v=>v!=null);
  const gv=g=>g?[...vals(g.front),...vals(g.rear)]:[];
  const rmax=Math.max(state.limit+5,...vals(rod.front),...vals(rod.rear),...gv(gRod),10);
  const rTop=Math.ceil(rmax/10)*10;
  const rTicks=[];for(let v=0;v<=rTop;v+=rTop>60?20:10)rTicks.push(v);
  const smax=Math.max(1,...vals(st.front).map(Math.abs),...vals(st.rear).map(Math.abs),...gv(gSt).map(Math.abs));
  const step=smax<=2?0.5:smax<=5?1:smax<=10?2:5;
  const sTop=Math.ceil(smax/step)*step;
  const sTicks=[];for(let v=-sTop;v<=sTop+1e-9;v+=step)sTicks.push(+v.toFixed(2));
  chart('chRod',{title:'Worst rod-end angle',cap:'Highest tilt of any rod end on that axle.',xs,series:rod,ghost:gRod,yMin:0,yMax:rTop,ticks:rTicks,limit:state.limit,unit:'°'});
  chart('chSteer',{title:'Roll steer',cap:'Effect on the truck. Positive turns it left.',xs,series:st,ghost:gSt,yMin:-sTop,yMax:sTop,ticks:sTicks,zero:true,unit:'°'});
  // shock length through articulation (left shock; the right one mirrors it)
  const shk={front:pick('front',m=>m.shocks[0].len),rear:pick('rear',m=>m.shocks[0].len)},gShk=ghost(m=>m.shocks[0].len);
  const sf=state.front.shock,sr=state.rear.shock;
  const hl=[{v:sf.min,label:'Front compressed'},{v:sf.max,label:'Front extended'}];
  if(sr.min!==sf.min)hl.push({v:sr.min,label:'Rear compressed'});
  if(sr.max!==sf.max)hl.push({v:sr.max,label:'Rear extended'});
  if(sr.min===sf.min&&sr.max===sf.max){hl[0].label='Compressed';hl[1].label='Extended';}
  const shAll=[...vals(shk.front),...vals(shk.rear),...gv(gShk),...hl.map(h=>h.v)];
  const shStep=niceStep(Math.max(...shAll)-Math.min(...shAll));
  const shLo=Math.floor((Math.min(...shAll)-2)/shStep)*shStep,shHi=Math.ceil((Math.max(...shAll)+2)/shStep)*shStep;
  chart('chShock',{title:'Shock length',cap:'Left shock, eye to eye. It shortens as the left tire lifts. Dashed lines are the travel limits.',xs,series:shk,ghost:gShk,yMin:shLo,yMax:shHi,ticks:range(shLo,shHi,shStep),hlines:hl,unit:' mm'});
  renderHeaveChart(B);
  const asTitle='Anti-squat',asCap='Rear is anti-squat, front is anti-lift. Average of the left and right instant centres; 100% means that end neither squats nor lifts under throttle.';
  if(!(state.cg>0)){$("chAS").innerHTML=`<h3>${asTitle}</h3><p class="empty">Enter a CG height to chart anti-squat.</p>`;return;}
  const as={front:pick('front',m=>m.asAvg),rear:pick('rear',m=>m.asAvg)};
  const av=[...vals(as.front),...vals(as.rear)],avAll=[...av,...gv(gAs)];
  if(!av.length){$("chAS").innerHTML=`<h3>${asTitle}</h3><p class="empty">The links never cross in side view, so there is nothing to chart.</p>`;return;}
  let lo=Math.max(-100,Math.min(0,...avAll)),hi=Math.min(300,Math.max(100,...avAll));
  const span=hi-lo,aStep=[10,20,25,50,100,200,500].find(s=>span/s<=6)||1000;
  lo=Math.floor(lo/aStep)*aStep;hi=Math.ceil(hi/aStep)*aStep;
  const aTicks=[];for(let v=lo;v<=hi+1e-9;v+=aStep)aTicks.push(v);
  chart('chAS',{title:asTitle,cap:asCap,xs,series:as,ghost:gAs,yMin:lo,yMax:hi,ticks:aTicks,ref:{v:100,label:'100%'},unit:'%'});
}
const niceStep=span=>[0.5,1,2,5,10,20,25,50,100,200].find(s=>span/s<=6)||500;
const range=(lo,hi,st)=>{const a=[];for(let v=lo;v<=hi+1e-9;v+=st)a.push(+v.toFixed(3));return a;};
const sgnLbl=(d,u)=>`${d>0?'+':d<0?'−':''}${Math.abs(d)}${u}`;
const XFLEX={min:-RANGE,max:RANGE,ticks:[-60,-30,0,30,60],lbl:d=>sgnLbl(d,'°'),tip:d=>`${sgnLbl(d,'°')} flex`,name:'articulation',cur:()=>state.flex};
const XHEAVE={min:-HRANGE,max:HRANGE,ticks:[-25,-10,0,10,25],lbl:d=>sgnLbl(d,' mm'),tip:d=>d===0?'Ride height':`${Math.abs(d)} mm ${d>0?'bump':'droop'}`,name:'bump and droop',cur:()=>hv()};
const HM={
  as:{label:'Anti-squat',unit:'%',get:(h,k)=>h.as,cap:'Rear is anti-squat, front is anti-lift. Compression on the right, droop on the left.'},
  rc:{label:'Roll centre',unit:' mm',get:(h,k)=>h.rc,cap:'Roll centre height above the ground as the axle moves up and down.'},
  pitch:{label:'Pinion angle',unit:'°',get:(h,k)=>k==='front'?h.pitch:-h.pitch,cap:'Change in pinion angle; positive is nose up. Big changes work the driveshaft joints harder.'},
  ty:{label:'Side shift',unit:' mm',get:(h,k)=>h.ty,cap:'How far the axle moves sideways as it moves up and down; positive is toward the left.'},
  shock:{label:'Shock length',unit:' mm',get:(h,k)=>h.shock,cap:'Shock eye-to-eye length. It should stay between its compressed and extended lengths.'}
};
function renderHeaveChart(B){
  const H=getSims().H,xs=range(-HRANGE,HRANGE,1),mt=HM[state.hm]||HM.as;
  $("hmSel").querySelectorAll('[data-hm]').forEach(b=>b.setAttribute('aria-checked',String(b.dataset.hm===(HM[state.hm]?state.hm:'as'))));
  const pick=(src,k)=>xs.map(d=>src[k]&&src[k][d]?mt.get(src[k][d],k):null);
  const ser={front:pick(H,'front'),rear:pick(H,'rear')},gh=B?{front:pick(B.H,'front'),rear:pick(B.H,'rear')}:null;
  let all=[...ser.front,...ser.rear,...(gh?[...gh.front,...gh.rear]:[])].filter(v=>v!=null);
  const host=$("chHeave");
  if(!all.length){host.innerHTML=`<h3>${mt.label}</h3><p class="empty">${state.hm==='as'&&!(state.cg>0)?'Enter a CG height to chart anti-squat.':'Nothing to chart for this setup.'}</p>`;return;}
  let hl=null,ref=null;
  if(state.hm==='as'){all=all.map(v=>Math.max(-100,Math.min(300,v)));all.push(0,100);ref={v:100};}
  if(state.hm==='shock'){const sf=state.front.shock;hl=[{v:sf.min,label:'Compressed'},{v:sf.max,label:'Extended'}];all.push(sf.min,sf.max);}
  if(state.hm==='pitch'||state.hm==='ty')all.push(0);
  const lo0=Math.min(...all),hi0=Math.max(...all),st=niceStep(Math.max(hi0-lo0,1));
  const lo=Math.floor(lo0/st)*st,hi=Math.ceil(hi0/st)*st;
  chart('chHeave',{title:`${mt.label} through bump and droop`,cap:mt.cap,xs,xr:XHEAVE,series:ser,ghost:gh,yMin:lo,yMax:hi===lo?lo+st:hi,ticks:range(lo,hi===lo?lo+st:hi,st),hlines:hl,ref,zero:state.hm==='pitch'||state.hm==='ty',unit:mt.unit});
}
function chart(id,o){
  const host=$(id);
  const xr=o.xr||XFLEX;
  const W=Math.max(260,host.clientWidth||400),H=200,m={l:44,r:46,t:10,b:26};
  const X=d=>m.l+(d-xr.min)/(xr.max-xr.min)*(W-m.l-m.r), Y=v=>m.t+(o.yMax-v)/(o.yMax-o.yMin)*(H-m.t-m.b);
  const n=v=>+v.toFixed(1);
  const fmt=v=>(Math.abs(v)<1e-9?0:+v.toFixed(1))+(o.unit||'');
  let s=`<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${o.title} versus ${xr.name}, front and rear">`;
  s+=`<rect x="0" y="0" width="${W}" height="${H}" fill="transparent"/>`;
  o.ticks.forEach(v=>{s+=`<line x1="${m.l}" x2="${W-m.r}" y1="${n(Y(v))}" y2="${n(Y(v))}" class="c-grid" stroke-width="1"/>`;s+=`<text x="${m.l-6}" y="${n(Y(v)+4)}" text-anchor="end">${fmt(v)}</text>`;});
  if(o.zero)s+=`<line x1="${m.l}" x2="${W-m.r}" y1="${n(Y(0))}" y2="${n(Y(0))}" class="c-muted" stroke-width="1"/>`;
  xr.ticks.forEach(d=>{s+=`<text x="${n(X(d))}" y="${H-6}" text-anchor="middle">${xr.lbl(d)}</text>`;});
  if(o.ref&&o.ref.v>=o.yMin&&o.ref.v<=o.yMax){s+=`<line x1="${m.l}" x2="${W-m.r}" y1="${n(Y(o.ref.v))}" y2="${n(Y(o.ref.v))}" class="c-muted" stroke-width="1.2" stroke-dasharray="2 3"/>`;}
  if(o.hlines)o.hlines.forEach((h,j)=>{if(h.v<o.yMin||h.v>o.yMax)return;s+=`<line x1="${m.l}" x2="${W-m.r}" y1="${n(Y(h.v))}" y2="${n(Y(h.v))}" class="c-warn" stroke-width="1.2" stroke-dasharray="6 4"/><text x="${m.l+4+(j%2)*0}" y="${n(Y(h.v)+(h.v>(o.yMin+o.yMax)/2?13:-5))}" class="lim">${h.label}</text>`;});
  if(o.limit!=null&&o.limit<=o.yMax){s+=`<line x1="${m.l}" x2="${W-m.r}" y1="${n(Y(o.limit))}" y2="${n(Y(o.limit))}" class="c-warn" stroke-width="1.5" stroke-dasharray="6 4"/>`;}
  s+=`<line x1="${n(X(xr.cur()))}" x2="${n(X(xr.cur()))}" y1="${m.t}" y2="${H-m.b}" class="c-axis" stroke-width="1.5"/>`;
  const path=arr=>{let d='',pen=false;arr.forEach((v,i)=>{if(v==null){pen=false;return;}d+=(pen?'L':'M')+n(X(o.xs[i]))+' '+n(Y(v))+' ';pen=true;});return d;};
  s+=`<clipPath id="ge-clip-${id}"><rect x="${m.l}" y="${m.t-2}" width="${W-m.l-m.r}" height="${H-m.t-m.b+4}"/></clipPath><g clip-path="url(#ge-clip-${id})">`;
  if(o.ghost){
    s+=`<path d="${path(o.ghost.rear)}" class="s-rear" fill="none" stroke-width="5" opacity=".2" stroke-linejoin="round" stroke-linecap="round"/>`;
    s+=`<path d="${path(o.ghost.front)}" class="s-front" fill="none" stroke-width="5" opacity=".2" stroke-linejoin="round" stroke-linecap="round"/>`;
  }
  s+=`<path d="${path(o.series.rear)}" class="s-rear" fill="none" stroke-width="2" stroke-dasharray="6 4" stroke-linejoin="round"/>`;
  s+=`<path d="${path(o.series.front)}" class="s-front" fill="none" stroke-width="2" stroke-linejoin="round"/></g>`;
  // direct labels at right end
  const last=arr=>{for(let i=arr.length-1;i>=0;i--)if(arr[i]!=null)return {i,v:arr[i]};return null;};
  const lf=last(o.series.front),lr=last(o.series.rear);
  const clampY=y=>Math.max(m.t+4,Math.min(H-m.b-2,y));
  let yf=lf?clampY(Y(lf.v)):null,yr=lr?clampY(Y(lr.v)):null;
  if(yf!=null&&yr!=null&&Math.abs(yf-yr)<13){const mid=(yf+yr)/2,up=yf<=yr?-1:1;yf=mid+up*6.5;yr=mid-up*6.5;}
  if(lf)s+=`<text x="${n(X(o.xs[lf.i])+5)}" y="${n(yf+4)}" class="dl">Front</text>`;
  if(lr)s+=`<text x="${n(X(o.xs[lr.i])+5)}" y="${n(yr+4)}" class="dl">Rear</text>`;
  if(o.limit!=null&&o.limit<=o.yMax)s+=`<text x="${n(X((xr.min+xr.max)/2))}" y="${n(Y(o.limit)-5)}" text-anchor="middle" class="lim">Limit ${fmt(o.limit)}</text>`;
  s+=`<g class="xh" visibility="hidden"><line class="c-muted" stroke-width="1" y1="${m.t}" y2="${H-m.b}"/><circle class="f-sheet s-front" r="4" stroke-width="2"/><circle class="f-sheet s-rear" r="4" stroke-width="2"/></g>`;
  s+='</svg>';
  host.innerHTML=`<h3>${o.title}</h3><p class="cap">${o.cap}</p>${s}<div class="ctip" hidden></div>`;
  const svgEl=host.querySelector('svg'),xh=svgEl.querySelector('.xh'),tip=host.querySelector('.ctip');
  const [ln,cf,cr]=xh.children;
  const show=e=>{
    const r=svgEl.getBoundingClientRect(),sx=(e.clientX-r.left)*W/r.width;
    const d=Math.max(xr.min,Math.min(xr.max,Math.round(xr.min+(sx-m.l)/(W-m.l-m.r)*(xr.max-xr.min))));
    const i=d-xr.min,vf=o.series.front[i],vr=o.series.rear[i],x=X(d);
    ln.setAttribute('x1',x);ln.setAttribute('x2',x);
    [[cf,vf],[cr,vr]].forEach(([c,v])=>{if(v==null||v<o.yMin||v>o.yMax)c.setAttribute('visibility','hidden');else{c.removeAttribute('visibility');c.setAttribute('cx',x);c.setAttribute('cy',Y(v));}});
    xh.setAttribute('visibility','visible');
    const gs=(g,k)=>{if(!o.ghost)return '';const v=o.ghost[k][i];return ` (B ${v==null?'locked':fmt(v)})`;};
    tip.innerHTML=`<b>${xr.tip(d)}</b><br>Front ${vf==null?'locked':fmt(vf)}${gs(o.ghost,'front')}<br>Rear ${vr==null?'locked':fmt(vr)}${gs(o.ghost,'rear')}`;
    tip.hidden=false;
    const px=x*r.width/W+svgEl.offsetLeft,tw=tip.offsetWidth;
    tip.style.left=Math.max(0,Math.min(host.clientWidth-tw,px+(px>host.clientWidth/2?-tw-12:12)))+'px';
    tip.style.top=(svgEl.offsetTop+8)+'px';
  };
  const hide=()=>{xh.setAttribute('visibility','hidden');tip.hidden=true;};
  svgEl.addEventListener('pointermove',show);
  svgEl.addEventListener('pointerdown',show);
  svgEl.addEventListener('pointerleave',hide);
}

/* ---------- flex strip under the articulation slider ---------- */
function renderHeat(SIM){
  const wrap=$("heatWrap"),el=$("heat");
  const W=Math.max(120,(wrap.clientWidth||400)-16),H=14,lim=state.limit,st=[];
  for(let d=-RANGE;d<=RANGE;d++){
    let v=0;
    for(const k of ['front','rear']){
      const m=SIM[k].res[d];
      if(!m||m.worst.ang>lim||m.shocks.some(x=>x.st)||m.touch.length){v=2;break;}
      const sk=state[k].shock;
      if(m.worst.ang>lim*0.9||m.shocks.some(x=>x.len<sk.min+2||x.len>sk.max-2))v=1;
    }
    st.push(v);
  }
  const cw=W/st.length,cls=['hz-ok','hz-near','hz-bad'];
  let g=`<defs><pattern id="hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="6" height="6" class="hz-badbg"/><line x1="0" y1="0" x2="0" y2="6" class="hz-badline" stroke-width="3"/></pattern></defs>`;
  for(let i=0;i<st.length;){let j=i;while(j<st.length&&st[j]===st[i])j++;
    g+=`<rect x="${(i*cw).toFixed(1)}" y="0" width="${((j-i)*cw+0.5).toFixed(1)}" height="${H}" class="${cls[st[i]]}"${st[i]===2?' fill="url(#hatch)"':''}/>`;i=j;}
  g+=`<line x1="${(W/2).toFixed(1)}" x2="${(W/2).toFixed(1)}" y1="0" y2="${H}" class="c-ink" stroke-width="1"/>`;
  el.setAttribute('viewBox',`0 0 ${W} ${H}`);el.innerHTML=g;
  // clear range around ride height, and what limits it
  let pos=0,neg=0;
  while(pos<RANGE&&st[RANGE+pos+1]!==2)pos++;
  while(neg<RANGE&&st[RANGE-neg-1]!==2)neg++;
  const first=test=>Math.min(...['front','rear'].map(k=>{const n=limNum(scanLimit(SIM[k],test));return n==null?RANGE+1:n;}));
  const parts=[['shocks',first(shockTest)],['rod ends',first(bindTest(lim))],['tires',first(touchTest)]].filter(x=>x[1]<=RANGE).sort((a,b)=>a[1]-b[1]);
  const clear=st[RANGE]===2?'Past a limit at ride height.':(pos===RANGE&&neg===RANGE?`Clear through ±${RANGE}°.`:`Clear from −${neg}° to +${pos}°.`);
  $("heatTxt").textContent=clear+(parts.length?` First limits: ${parts.map(x=>`${x[0]} at ${x[1]}°`).join(', ')}.`:'');
}

/* ---------- dragging mounts on the drawing ---------- */
const snapMM=v=>Math.round(v*2)/2;
function worldFrom(e){
  const ctm=svg.getScreenCTM();if(!ctm||!G)return null;
  const pt=svg.createSVGPoint();pt.x=e.clientX;pt.y=e.clientY;
  const p=pt.matrixTransform(ctm.inverse());
  if(dragH.view==='top')return {x:p.x,y:-p.y};
  if(dragH.view==='side')return {x:p.x,z:G.zmax-(p.y-G.sideTop)};
  return {y:(G.ecx[dragH.key]-p.x)/G.ke,z:G.zmax-(p.y-G.endTop0)/G.ke};
}
function dragTipShow(e,o){
  const tipEl=$("dragTip"),r=wrap.getBoundingClientRect();
  const yl=dragH.signed?'Offset':'Half-spacing';
  tipEl.innerHTML=`<b>${fieldName(dragH.grp,dragH.end,dragH.key)}, ${NAMES[dragH.key].toLowerCase()}</b><br>Inboard ${o.u} mm<br>${yl} ${o.y} mm<br>Height ${o.z} mm`;
  tipEl.hidden=false;
  const w=tipEl.offsetWidth,h=tipEl.offsetHeight;
  let x=e.clientX-r.left+16,y=e.clientY-r.top+16;
  if(x+w>r.width)x=e.clientX-r.left-w-16;
  if(y+h>r.height)y=e.clientY-r.top-h-16;
  tipEl.style.left=Math.max(0,x)+'px';tipEl.style.top=Math.max(0,y)+'px';
}
function moveDrag(e){
  if(!dragH)return;
  const P=worldFrom(e);if(!P)return;
  e.preventDefault();
  const o=state[dragH.key][dragH.grp][dragH.end];
  if(P.x!=null)o.u=snapMM(inward(dragH.key)*(P.x-axX(dragH.key)));
  if(P.y!=null){let y=dragH.signed?P.y:(dragH.side<0?-P.y:P.y);if(!dragH.signed)y=Math.max(0,y);o.y=snapMM(y);}
  if(P.z!=null)o.z=snapMM(Math.max(0,P.z));
  dragTipShow(e,o);
  if(!dragRAF)dragRAF=requestAnimationFrame(()=>{dragRAF=0;draw();});
}
function endDrag(){
  if(!dragH)return;
  dragH=null;layoutLock=null;focusSel=null;
  $("dragTip").hidden=true;
  wrap.classList.remove('dragging');
  save();renderFields();if(state.view==='simple')renderSimple();draw();
}
svg.addEventListener('pointerdown',e=>{
  const el=e.target.closest&&e.target.closest('.hdl');if(!el||!G)return;
  dragH=HANDLES[+el.dataset.h];if(!dragH)return;
  e.preventDefault();
  layoutLock={xmin:G.xmin,xmax:G.xmax,zmax:G.zmax,zmin:G.zmin};
  try{svg.setPointerCapture(e.pointerId);}catch(_){}
  wrap.classList.add('dragging');
  focusSel={key:dragH.key,lk:dragH.grp,end:dragH.end,dim:dragH.view==='top'?'y':'z'};
  moveDrag(e);
});
svg.addEventListener('pointermove',moveDrag);
svg.addEventListener('pointerup',endDrag);
svg.addEventListener('pointercancel',endDrag);
svg.addEventListener('lostpointercapture',endDrag);

/* ---------- inputs: full view ---------- */
const ROWS=[['u','Inboard of axle'],['y','Half-spacing'],['z','Height']];
const ROWS3=[['u','Inboard of axle'],['y','Offset, + left'],['z','Height']];
const fid=p=>'ge-f-'+p.replace(/\./g,'-'); // v0.16.0: the tab's prefix
const numIn=(p,label)=>`<input id="${fid(p)}" type="number" inputmode="decimal" step="0.5" data-path="${p}" value="${getPath(p)}" aria-label="${label}">`;
function renderFields(){
  const grp=(lk,title,cls,rows=ROWS,extra='')=>{
    const hk=lk.replace(/R$/,'');
    let r=`<div class="grp ${cls}" role="group" aria-label="${title}"><h3>${title}</h3><table class="ft"><thead><tr><th></th><th scope="col">Axle end</th><th scope="col">Frame end</th></tr></thead><tbody>`;
    rows.forEach(([key,label])=>{
      const pa=`${tab}.${lk}.ax.${key}`, pf=`${tab}.${lk}.fr.${key}`;
      r+=`<tr><th scope="row"><span class="rh">${label}<button type="button" class="qtip" data-tip="${tipOf(hk+'.'+key)}" aria-label="About ${title.toLowerCase()} ${label.toLowerCase()}">?</button></span></th><td>${numIn(pa,`${title}, axle end, ${label}`)}</td><td>${numIn(pf,`${title}, frame end, ${label}`)}</td></tr>`;
    });
    return r+extra+'</tbody></table></div>';
  };
  const t3=is3(tab),asym=isAsym(tab);
  let h=`<div class="modesel"><div class="seg" role="radiogroup" aria-label="${NAMES[tab]} suspension type"><button type="button" role="radio" data-mode="4link" aria-checked="${!t3}">4-link</button><button type="button" role="radio" data-mode="3link" aria-checked="${t3}">3-link + panhard</button></div><button type="button" class="qtip" data-tip="${tipOf('mode')}" aria-label="About suspension type">?</button></div>`;
  h+=`<div class="modesel"><label class="geChk" for="ge-mirror"><input type="checkbox" id="ge-mirror"${asym?'':' checked'}> Left and right links are mirror images</label><button type="button" class="qtip" data-tip="${tipOf('asym')}" aria-label="About mirrored links">?</button></div>`;
  if(t3)h+=grp('upper3','Upper link','upper',ROWS3);
  else h+=grp('upper',asym?'Upper link, left':'Upper links','upper')+(asym?grp('upperR','Upper link, right','upper'):'');
  h+=grp('lower',asym?'Lower link, left':'Lower links','lower')+(asym?grp('lowerR','Lower link, right','lower'):'');
  if(t3)h+=grp('panhard','Panhard bar','pan',ROWS3);
  const lenRow=`<tr><th scope="row"><span class="rh">Length, short / long<button type="button" class="qtip" data-tip="${tipOf('shock.len')}" aria-label="About shock length">?</button></span></th><td>${numIn(`${tab}.shock.min`,'Shock length fully compressed')}</td><td>${numIn(`${tab}.shock.max`,'Shock length fully extended')}</td></tr>`;
  // v0.34.0: Shock size fills short / long from SHOCK_SIZES (Typed when they match none)
  const sizeRow=`<tr><th scope="row"><span class="rh">Shock size<button type="button" class="qtip" data-tip="${tipOf('shock.size')}" aria-label="About shock size">?</button></span></th><td colspan="2"><select id="ge-shkSize" data-shk="1" aria-label="${NAMES[tab]} shock size">${SHOCK_SIZES.map(([x,n])=>`<option value="${x}">${x} mm (${n} to ${x})</option>`).join('')}<option value="">Typed</option></select></td></tr>`;
  h+=grp('shock','Shocks','pan',ROWS,sizeRow+lenRow);
  $("fields").innerHTML=h;syncPresets();
  $("copy").textContent=tab==='front'?'Copy front to rear':'Copy rear to front';
}
const flexEl=$("flex"),heaveEl=$("heave");
function syncGlobals(){Q('.globals input[data-path]').forEach(i=>{i.value=getPath(i.dataset.path);});flexEl.value=state.flex;heaveEl.value=hv();syncPresets();}
// v0.34.0: the preset selects follow the numbers (Typed when they match none)
function syncPresets(){
  const w=WB_PRESETS.find(x=>Math.abs(x-state.wb)<1e-6);
  Q('select.geWbPreset').forEach(b=>{if(document.activeElement!==b)b.value=w?String(w):'';});
  const z=$("fields").querySelector('select[data-shk]'); // built by renderFields (not in the panel markup)
  if(z&&document.activeElement!==z){const n=shockSizeOf(state[tab].shock);z.value=n?String(n):'';}
}
function updateFlexLabel(){
  const v=state.flex,S=simCache.S;
  let past='';
  if(S&&v!==0){const lim=Math.min(limNum(scanLimit(S.front,shockTest))??99,limNum(scanLimit(S.rear,shockTest))??99);if(Math.abs(v)>lim)past=', past shock travel';}
  $("flexOut").textContent=v===0?'0°, ride height':`${Math.abs(v)}°, ${v>0?'left':'right'} tire up${past}`;
  const h=hv();
  $("heaveOut").textContent=h===0?'Ride height':`${Math.abs(h)} mm ${h>0?'bump':'droop'}`;
}

/* ---------- inputs: simple view ---------- */
const SL=[['len','Length'],['wa','Width at axle'],['wf','Width at chassis'],['ha','Height at axle'],['hf','Height at chassis']];
const slGet=(k,lk,f)=>{const o=state[k][lk];return f==='len'?o.fr.u-o.ax.u:f==='wa'?2*o.ax.y:f==='wf'?2*o.fr.y:f==='ha'?o.ax.z:o.fr.z;};
const slSet=(k,lk,f,v)=>{const o=state[k][lk];if(f==='len')o.fr.u=o.ax.u+v;else if(f==='wa')o.ax.y=v/2;else if(f==='wf')o.fr.y=v/2;else if(f==='ha')o.ax.z=v;else o.fr.z=v;};
const complexAxle=k=>is3(k)||isAsym(k);
const linksSame=()=>JSON.stringify([state.front.lower,state.front.upper])===JSON.stringify([state.rear.lower,state.rear.upper]);
function renderSimple(){
  const same=!!state.simpleSame&&linksSame();
  const helpB=(key,label)=>`<button type="button" class="qtip" data-tip="${tipOf(key)}" aria-label="About ${label.toLowerCase()}">?</button>`;
  const g=(id,label,path,help)=>`<label><span class="lh">${label}${helpB(help,label)}</span><input id="ge-${id}" type="number" inputmode="decimal" step="1" data-path="${path}" value="${getPath(path)}"></label>`;
  let h='<h2>Truck</h2><div class="globals">';
  h+=`<label><span class="lh">Wheelbase preset${helpB('wbPreset','Wheelbase preset')}</span>${wbSel('ge-s-wbPreset')}</label>`+g('s-wb','Wheelbase (mm)','wb','wb')+g('s-tireD','Tire diameter (mm)','tireD','tireD')+g('s-cg','CG height (mm)','cg','cg')+g('s-limit','Rod-end limit (°)','limit','limit')+g('s-need','Flex you need (°)','need','need');
  h+='</div><h2>Links</h2>';
  h+=`<div class="modesel"><label class="geChk" for="ge-sSame"><input type="checkbox" id="ge-sSame"${same?' checked':''}> Same links front and rear</label>${helpB('same','Same links front and rear')}</div>`;
  const axles=same?[['both','']]:[['front','Front'],['rear','Rear']];
  axles.forEach(([k,title])=>{
    const src=k==='both'?'front':k;
    const cx=(k==='both'?['front','rear']:[k]).filter(complexAxle);
    if(title)h+=`<h3 class="axh">${title}</h3>`;
    if(cx.length){
      h+=`<div class="sp-warn">The ${cx.map(x=>NAMES[x].toLowerCase()).join(' and ')} ${cx.length>1?'use':'uses'} a 3-link or uneven links, which the simple view doesn’t cover. Edit it in Full view, or switch it to a plain 4-link here.<br><button type="button" class="btn sm" data-simplify="${cx.join(',')}">Use a plain 4-link</button></div>`;
      return;
    }
    ['upper','lower'].forEach(lk=>{
      const nm=lk==='upper'?'Upper links':'Lower links';
      h+=`<div class="grp ${lk}" role="group" aria-label="${title} ${nm}"><h3>${nm}</h3><table class="ft sp"><tbody>`;
      SL.forEach(([f,label])=>{
        h+=`<tr><th scope="row"><span class="rh">${label}${helpB('sl.'+f,label)}</span></th><td><input id="ge-s-${k}-${lk}-${f}" type="number" inputmode="decimal" step="0.5" data-simple="${k}.${lk}.${f}" value="${+slGet(src,lk,f).toFixed(2)}" aria-label="${title} ${nm}, ${label}"></td></tr>`;
      });
      h+='</tbody></table></div>';
    });
  });
  h+='<p class="sp-note">All in mm. Measure with the truck on a flat table, sitting on its wheels. Widths are centre to centre across the left and right rod ends.</p>';
  h+='<p class="sp-note">Full view adds shocks, 3-link and uneven links, bump and droop, charts, saved setups and A/B comparison.</p>';
  $("simplePanel").innerHTML=h;
}

/* ---------- report card (simple view) ---------- */
const PILL={good:['✓','Good'],watch:['!','Check'],bad:['✕','Problem'],info:['i','Info']};
function simpleAction(lk,end,dim,s){
  const nm=lk==='panhard'?'panhard':lk.startsWith('upper')?'upper':'lower',endw=end==='ax'?'axle':'chassis';
  if(dim==='z')return `${s>0?'raise':'lower'} the ${nm} link mount${signedLk(lk)||isAsymLk(lk)?'':'s'} on the ${endw}`;
  if(dim==='y')return signedLk(lk)?`move the ${nm} ${endw} mount ${s>0?'left':'right'}`:`${s>0?'widen':'narrow'} the ${nm} links at the ${endw} (1 mm each side)`;
  return end==='fr'?`${s>0?'lengthen':'shorten'} the ${nm} link${signedLk(lk)?'':'s'}`:`move the ${nm} axle mount ${s>0?'inboard':'outboard'}`;
}
const isAsymLk=lk=>/R$/.test(lk);
function bestFix(k,mk,goal){
  const S=simCache.sens&&simCache.sens[k];if(!S||S.base[mk]==null)return '';
  const b=S.base[mk];
  const it=Object.entries(S.d).map(([p,r])=>({p,v:r[mk]})).filter(x=>x.v!=null&&Math.abs(x.v)>=0.002).sort((x,y)=>Math.abs(y.v)-Math.abs(x.v))[0];
  if(!it)return '';
  const [lk,end,dim]=it.p.split('.');
  const s=goal==='zero'?(it.v*b>0?-1:1):(it.v>0?-1:1);
  return `Biggest fix: ${simpleAction(lk,end,dim,s)}. Each 1 mm ${goal==='zero'?`takes ${f2(Math.abs(it.v))}° off the roll steer`:`takes ${f2(Math.abs(it.v))}° off the worst rod end at 30° of flex`}.`;
}
function reportCard(k){ // v0.16.0: one axle's report card, also read by the dock's status chip
  const {C,S}=getSims(),need=Math.max(0,state.need||0);
  {
    const c=C[k],sim=S[k],items=[];
    if(c.problem||!sim.res[0]){items.push({st:'bad',t:'Links',p:c.problem||'These links can’t hold the axle in place.'});return items;}
    const r10=sim.res[10];
    if(r10){const v=Math.abs(r10.effect),st=v<=0.5?'good':v<=1?'watch':'bad';
      items.push({st,t:'Roll steer',p:v<0.05?'Neutral. The axle doesn’t steer itself as it flexes.':`${f2(v)}° of steer for every 10° of flex; it ${steerWords(r10.effect,10).replace('steers','turns')}.`,fix:st!=='good'?bestFix(k,'steer10','zero'):''});}
    const bind=scanLimit(sim,bindTest(state.limit)),bn=limNum(bind);
    items.push({st:bn>=need?'good':'bad',t:'Rod ends',
      p:bind.past?`No rod end reaches your ${f0(state.limit)}° limit within ${RANGE}° of flex.`:bind.at===0?`A rod end is already past your ${f0(state.limit)}° limit at ride height.`:bind.locked!=null?`The links lock up at ${bind.locked}° of flex.`:`A rod end reaches its limit at ${bind.at}° of flex${bn<need?`, before the ${f0(need)}° you need`:''}.`,
      fix:bn<need?bestFix(k,'rod30','min'):''});
    const sh=scanLimit(sim,shockTest),sn=limNum(sh);
    items.push({st:sh.at===0?'bad':sn>=need?'good':'watch',t:'Shock travel',
      p:sh.past?`The shocks have travel for more than ${RANGE}° of flex.`:sh.at===0?'The shocks are outside their travel at ride height. Check their lengths and mounts in Full view.':sh.locked!=null?`The shocks stay within travel until the links lock up at ${sh.locked}°.`:`The shocks allow ${sn}° of flex${sn<need?`, short of the ${f0(need)}° you need`:''}.`,
      fix:sn<need&&sh.at!==0?'Shocks mounted closer to the middle of the axle, or with more travel, allow more flex.':''});
    const tc=scanLimit(sim,touchTest),tn=limNum(tc);
    items.push(tn<=RANGE?{st:tn>=need?'watch':'bad',t:'Tire clearance',p:tc.at===0?'A link passes through a tire at ride height. Check the widths and track.':`A link touches a tire at ${tn}° of flex.`}:{st:'good',t:'Tire clearance',p:'No link touches a tire through the full range.'});
    if(c.rc!=null)items.push({st:'info',t:'Roll centre',p:`${f0(c.rc-hv())} mm high${state.cg>0?`, ${f0(Math.abs(c.rc-state.cg))} mm ${c.rc>=state.cg?'above':'below'} the CG`:''}. Higher means less lean on sidehills, but more side shift as the axle flexes.`});
    const as=sim.res[0].asAvg;
    if(as!=null){const w=k==='rear'?(as<90?'squats a little':as>110?'lifts':'stays about level'):(as<90?'rises a little':as>110?'pulls down':'stays about level');
      items.push({st:'info',t:k==='rear'?'Anti-squat':'Anti-lift',p:`${f0(as)}%. Under throttle the ${k} ${w}.`});}
    return items;
  }
}
function renderReport(){
  const card=reportCard,need=Math.max(0,state.need||0);
  let issues=0,html='<div class="report">';
  ['front','rear'].forEach(k=>{
    const items=card(k);issues+=items.filter(i=>i.st==='bad'||i.st==='watch').length;
    html+=`<div class="rcard"><h3>${NAMES[k]}${is3(k)?', 3-link':''}</h3><ul>${items.map(it=>`<li><div class="rt">${it.t}<span class="pill ${it.st}">${PILL[it.st][0]} ${PILL[it.st][1]}</span></div><p>${it.p}</p>${it.fix?`<p class="fix">${it.fix}</p>`:''}</li>`).join('')}</ul></div>`;
  });
  $("report").innerHTML=html+'</div>';
  $("reportCap").innerHTML=(issues?`${issues} ${issues===1?'thing needs':'things need'} a look.`:'Nothing flagged.')+` Rod ends, shocks and tires are checked against the ${f0(need)}° of flex you need. ${hb('report','How it’s judged')}`;
}

/* ---------- build sheet ---------- */
function buildRows(){
  const {S}=getSims(),U=state.units==='in';
  const fm=v=>v==null?'–':U?`${(v/25.4).toFixed(3)} in`:`${v.toFixed(1)} mm`;
  const lens=(k,lk)=>S[k].links.filter(l=>l.lk===lk).map(l=>({side:l.side,L:l.L}));
  const lenTxt=a=>!a.length?null:a.length===1||Math.abs(a[0].L-a[a.length-1].L)<0.05?fm(a[0].L):a.map(x=>`${x.side>0?'L':'R'} ${fm(x.L)}`).join(', ');
  const width=(k,lk,end)=>{const a=S[k].links.filter(l=>l.lk===lk&&l.side!==0);if(a.length<2)return null;const p=end==='ax'?'A':'F';return fm(a[0][p].y-a[1][p].y);};
  const shock=k=>S[k].res[0]?fm(S[k].res[0].shocks[0].len):'–';
  const rows=[
    ['Upper link length',k=>lenTxt(lens(k,'upper'))],
    ['Lower link length',k=>lenTxt(lens(k,'lower'))],
    ['Panhard length',k=>lenTxt(lens(k,'panhard'))],
    ['Upper width at axle',k=>width(k,'upper','ax')],['Upper width at chassis',k=>width(k,'upper','fr')],
    ['Lower width at axle',k=>width(k,'lower','ax')],['Lower width at chassis',k=>width(k,'lower','fr')],
    ['Shock length at ride height',shock],
    ['Shock size',k=>{const n=shockSizeOf(state[k].shock);return n?`${n} mm (${fm(state[k].shock.min)} to ${fm(n)} eye to eye)`:null;}] // v0.34.0: only when a size is picked
  ];
  return rows.map(([label,fn])=>[label,fn('front'),fn('rear')]).filter(r=>r[1]!=null||r[2]!=null);
}
function renderBuild(){
  Q('[data-units]').forEach(b=>b.setAttribute('aria-checked',String(b.dataset.units===state.units)));
  const rows=buildRows();
  let h='<table class="res"><thead><tr><th></th><th scope="col">Front</th><th scope="col">Rear</th></tr></thead><tbody>';
  rows.forEach(([l,f,r])=>{h+=`<tr><th scope="row">${l}</th><td>${f??'–'}</td><td>${r??'–'}</td></tr>`;});
  $("build").innerHTML=h+'</tbody></table><p class="cap">Lengths are rod-end centre to rod-end centre. Widths are centre to centre across the left and right rod ends.</p>';
}
function buildText(){
  return ['Link build sheet'].concat(buildRows().map(([l,f,r])=>`${l}: front ${f??'–'}, rear ${r??'–'}`)).join('\n');
}

/* ---------- copy helpers and setup codes ---------- */
function copyText(text,box,okMsg,failMsg){
  box.value=text;box.hidden=false;box.select();
  const done=()=>setStatus(okMsg),fail=()=>setStatus(failMsg);
  try{navigator.clipboard.writeText(text).then(done,fail);}catch(e){fail();}
}
const encodeSetup=o=>'LG1:'+btoa(unescape(encodeURIComponent(JSON.stringify(o))));
const decodeSetup=s=>{s=String(s).trim().replace(/\s+/g,'');if(!s.startsWith('LG1:'))throw new Error('prefix');return readDesign(decodeURIComponent(escape(atob(s.slice(4)))));};
function applyGeometry(data){
  const keep={};NONGEOM.forEach(k=>keep[k]=state[k]);
  state=merge(DEFAULT,data);Object.assign(state,keep);
  save();syncGlobals();renderFields();renderSimple();renderSetups();draw();
}
function stashCurrent(){
  const cur=JSON.stringify(geomOf(state));
  if(setups.some(x=>JSON.stringify(x.data)===cur))return false;
  upsert('Unsaved edits',geomOf(state));return true;
}

/* ---------- events ---------- */
document.addEventListener('input',e=>{
  const el=e.target;
  if(!el.closest||!el.closest('.ge-scope'))return; // v0.16.0: this tab's controls only
  if(el===flexEl){state.flex=parseInt(el.value,10)||0;save();draw();return;}
  if(el===heaveEl){state.heave=parseInt(el.value,10)||0;save();draw();return;}
  if(el.dataset&&el.dataset.simple){
    const v=parseFloat(el.value);if(!isFinite(v))return;
    const [k,lk,f]=el.dataset.simple.split('.');
    if((f==='len'||f==='wa'||f==='wf')&&v<=0)return;
    (k==='both'?['front','rear']:[k]).forEach(x=>slSet(x,lk,f,v));
    save();draw();return;
  }
  if(!el.matches||!el.matches('input[data-path]'))return;
  const v=parseFloat(el.value);
  if(!isFinite(v))return;
  const p=el.dataset.path;
  if((p==='wb'||p==='tireD'||p==='track'||p==='tireW'||p==='limit'||/shock\.(min|max)$/.test(p))&&v<=0)return;
  setPath(p,v);save();draw();syncPresets(); // v0.34.0
});
const fieldsEl=$("fields");
fieldsEl.addEventListener('focusin',e=>{
  const p=e.target.dataset&&e.target.dataset.path;if(!p)return;
  const [key,lk,end,dim]=p.split('.');
  focusSel=(end==='ax'||end==='fr')&&['u','y','z'].includes(dim)?{key,lk,end,dim}:null;draw();
});
fieldsEl.addEventListener('focusout',()=>{
  setTimeout(()=>{if(!fieldsEl.contains(document.activeElement)&&focusSel){focusSel=null;draw();}},0);
});
fieldsEl.addEventListener('click',e=>{
  const b=e.target.closest('[data-mode]');if(!b)return;
  state[tab].mode=b.dataset.mode;save();renderFields();draw();
});
// v0.34.0: the presets, with Undo
function setShockSize(x){
  const z=SHOCK_SIZES.find(q=>q[0]===x);if(!z){syncPresets();return;}
  K.undoable(`${NAMES[tab]} shocks: ${x} mm size, ${z[1]} to ${x} mm eye to eye.`,()=>{state[tab].shock.min=z[1];state[tab].shock.max=x;});
  save();renderFields();draw();
}
document.addEventListener('change',e=>{
  const el=e.target;if(!el.closest||!el.closest('.ge-scope'))return;
  if(el.classList&&el.classList.contains('geWbPreset')){const v=+el.value;if(!v){syncPresets();return;}
    if(Math.abs(v-state.wb)<1e-9)return;
    const id=el.id;wheelbaseUndoable(v,'Wheelbase preset');save();draw();
    const again=$(id.slice(3));if(again&&again!==document.activeElement)again.focus({preventScroll:true});return;} // v0.43.0: Basic's list was drawn again
  if(el.id==='ge-shkSize')setShockSize(+el.value);
});
fieldsEl.addEventListener('change',e=>{
  if(e.target.id!=='ge-mirror')return;
  const s=state[tab];
  if(!e.target.checked){s.lowerR=clone(s.lower);s.upperR=clone(s.upper);s.asym=1;}else s.asym=0;
  save();renderFields();draw();
});
const simpleEl=$("simplePanel");
simpleEl.addEventListener('change',e=>{
  if(e.target.id!=='ge-sSame')return;
  if(e.target.checked){state.rear.lower=clone(state.front.lower);state.rear.upper=clone(state.front.upper);state.simpleSame=1;}
  else state.simpleSame=0;
  save();renderSimple();draw();
});
simpleEl.addEventListener('click',e=>{
  const b=e.target.closest('[data-simplify]');if(!b)return;
  b.dataset.simplify.split(',').forEach(k=>{state[k].mode='4link';state[k].asym=0;});
  save();renderSimple();draw();
});
// v0.16.0: Simple / Full is the app's Basic / Advanced (TabKit); K.setMode puts basic-mode on this tab's panes
function setView(v){
  state.view=v==='simple'?'simple':'full';
  if(state.view==='simple'){state.heave=0;heaveEl.value=0;}
  K.setMode(state.view!=='simple');
  if(state.view==='simple')renderSimple();else{syncGlobals();renderFields();}
  draw();
}
$("hmSel").addEventListener('click',e=>{const b=e.target.closest('[data-hm]');if(!b)return;state.hm=b.dataset.hm;save();renderHeaveChart(getB());});
Q('[data-units]').forEach(b=>b.addEventListener('click',()=>{state.units=b.dataset.units;save();renderBuild();}));
$("copyBuild").addEventListener('click',()=>{
  const box=$("buildText");
  copyText(buildText(),box,'Copied the build sheet.','Couldn’t reach the clipboard. The build sheet is selected below the table; copy it from there.');
});
$("copyCode").addEventListener('click',()=>{
  copyText(encodeSetup(geomOf(state)),$("codeBox"),'Copied a setup code. Paste it into this page on any device to load the setup.','Couldn’t reach the clipboard. The code is selected in the box below; copy it from there.');
});
$("showImport").addEventListener('click',()=>{const r=$("importRow");r.hidden=!r.hidden;if(!r.hidden)$("importBox").focus();});
$("doImport").addEventListener('click',()=>{
  const box=$("importBox");
  let data;
  try{data=decodeSetup(box.value);if(!data||typeof data!=='object'||!data.front||!data.rear)throw new Error('shape');}
  catch(err){setStatus('That code couldn’t be read. Copy the whole code, starting with LG1:, and paste it again.');return;}
  const stashed=stashCurrent();applyGeometry(data);box.value='';$("importRow").hidden=true;
  setStatus(`Loaded the setup from the code.${stashed?' Your previous numbers are saved as "Unsaved edits".':''}`);
});

/* ---------- saved setups and A/B ---------- */
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function setStatus(t){$("setupStatus").textContent=t;}
function upsert(name,data){
  let s=setups.find(x=>x.name===name);
  if(s){s.data=data;s.t=Date.now();}
  else{s={id:'s'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),name,data,t:Date.now()};setups.push(s);}
  saveSetups();return s;
}
function renderSetups(){
  const ul=$("setupList");
  ul.innerHTML=setups.length?setups.map(s=>{
    let when='';try{when=new Date(s.t).toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'});}catch(e){}
    return `<li data-id="${esc(s.id)}"><span class="sname">${esc(s.name)}<small>${s.id===compareId?'Shown as B':esc(when)}</small></span><button type="button" class="btn sm" data-act="load">Load</button><button type="button" class="btn sm" data-act="del">Delete</button></li>`;
  }).join(''):'<li class="empty">No saved setups yet. Save one, or use Pin current as B above the drawing.</li>';
  $("cmpSel").innerHTML='<option value="">Nothing</option>'+setups.map(s=>`<option value="${esc(s.id)}"${s.id===compareId?' selected':''}>${esc(s.name)}</option>`).join('');
}
function setCompare(id){
  compareId=id||null;
  K.store.set(CKEY,compareId||null);
  renderSetups();draw();
}
$("pinB").addEventListener('click',()=>{
  let t='';try{t=new Date().toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});}catch(e){}
  const s=upsert(`B, pinned ${t}`.trim(),geomOf(state));
  setCompare(s.id);
  setStatus(`Pinned "${s.name}" as B. Change anything and the drawing, charts and A vs B table show the difference.`);
});
$("cmpSel").addEventListener('change',e=>setCompare(e.target.value));
$("saveSetup").addEventListener('click',()=>{
  const inp=$("setupName");
  const name=inp.value.trim()||`Setup ${setups.length+1}`;
  const existed=setups.some(x=>x.name===name);
  upsert(name,geomOf(state));inp.value='';renderSetups();
  if(compareId)draw();
  setStatus(existed?`Updated "${name}".`:`Saved "${name}".`);
});
$("setupName").addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$("saveSetup").click();}});
$("setupList").addEventListener('click',e=>{
  const btn=e.target.closest('button[data-act]');if(!btn)return;
  const id=btn.closest('li').dataset.id,s=setups.find(x=>x.id===id);if(!s)return;
  if(btn.dataset.act==='load'){
    const stashed=stashCurrent();applyGeometry(s.data);
    setStatus(`Loaded "${s.name}".${stashed?' Your previous numbers are saved as "Unsaved edits".':''}`);
  } else if(btn.dataset.act==='del'){
    if(btn.dataset.armed){
      setups=setups.filter(x=>x.id!==id);saveSetups();
      if(compareId===id)setCompare(null);else renderSetups();
      setStatus(`Deleted "${s.name}".`);
    } else {
      btn.dataset.armed='1';btn.textContent='Confirm';
      setTimeout(()=>{if(btn.isConnected){delete btn.dataset.armed;btn.textContent='Delete';}},4000);
    }
  }
});
$("flex0").addEventListener('click',()=>{state.flex=0;flexEl.value=0;save();draw();});
$("heave0").addEventListener('click',()=>{state.heave=0;heaveEl.value=0;save();draw();});
Q('.geAxTabs button').forEach(b=>{
  b.addEventListener('click',()=>{
    tab=b.dataset.tab;
    Q('.geAxTabs button').forEach(x=>x.setAttribute('aria-selected',x===b?'true':'false'));
    renderFields();
  });
});
$("copy").addEventListener('click',()=>{
  const other=tab==='front'?'rear':'front';
  state[other]=clone(state[tab]);
  save();draw();
  setStatus(`Copied the ${NAMES[tab].toLowerCase()} links, panhard and shocks to the ${other}.`);
});
function doReset(){ // v0.16.0: the dock's Reset, with Undo
  K.undoable('Reset the link geometry to the example truck.',()=>{const keep={view:state.view,units:state.units,hm:state.hm};state=freshState();Object.assign(state,keep);rodAllow=ROD_ALLOW;});
  syncGlobals();renderFields();renderSimple();draw();K.persist();after();
}
$("reset").addEventListener('click',doReset);

let lastW=0;
const ro=new ResizeObserver(()=>{const w=wrap.clientWidth;if(w&&Math.abs(w-lastW)>1){lastW=w;draw();}}); // v0.16.0: not while the tab is hidden
ro.observe(wrap);



/* ==================== v0.16.0: the Link geometry tab inside the shell ==================== */
let booted = false, dockT = 0;
const dockSoon = () => { clearTimeout(dockT); dockT = setTimeout(dockInfo, 30); };
function after() { dockSoon(); }
function update() { if (!booted) return; draw(); refreshBridges(); dockSoon(); }

/* the Truck rows of Advanced (the standalone's "Truck" globals, as the app's rows: a slider + a typed box each, a "?") */
const TRUCK = [["wb", "Wheelbase", "mm", 1, 150, 500], ["tireD", "Tire diameter", "mm", 1, 60, 200], ["track", "Track width", "mm", 1, 120, 360], ["tireW", "Tire width", "mm", 1, 20, 90],
  ["cg", "CG height", "mm", 1, 0, 160], ["limit", "Rod-end limit", "°", 1, 10, 45], ["linkD", "Link diameter", "mm", 0.5, 0, 12], ["need", "Flex you need", "°", 1, 0, 60]];
function renderTruck() {
  $("truckRows").innerHTML = TRUCK.map(([k, lab, u, st, lo, hi]) => (k === "wb" ? `<div class="row"><label for="ge-g-wbPreset">Wheelbase preset<button type="button" class="qtip" data-tip="${tipOf("wbPreset")}" aria-label="About the wheelbase preset">?</button></label><div class="ctl">${wbSel("ge-g-wbPreset")}</div></div>` : "") + `<div class="row"><label>${lab} (${u})<button type="button" class="qtip" data-tip="${tipOf(k)}" aria-label="About ${lab.toLowerCase()}">?</button></label>` +
    `<div class="ctl"><input type="number" id="ge-g-${k}" inputmode="decimal" step="${st}" min="0" data-smin="${lo}" data-smax="${hi}" data-path="${k}" value="${getPath(k)}"></div></div>`).join("");
  syncPresets(); // v0.34.0
}
/* the other tabs' truck numbers, as tools (with Undo): the set has no shared truck profile, by choice */
function otherWb() { try { const v = +BumperApp.getState().bpWheelbase; return v > 0 ? v : null; } catch (_) { return null; } }
function otherTire() { try { const v = +RearBumperApp.getState().rbTireD; return v > 0 ? v : null; } catch (_) { return null; } }
function refreshBridges() {
  const w = otherWb(), b = $("useWb"); if (b) { b.textContent = `Use the Front bumper tab's wheelbase${w ? ` (${+w.toFixed(1)})` : ""}`; b.disabled = !w || Math.abs(w - state.wb) < 1e-9; }
  const tb = $("useTire"); if (tb) tb.disabled = false;
}
function useNumber(key, v, what) {
  if (!(v > 0) || Math.abs(v - state[key]) < 1e-9) return;
  if (key === "wb") wheelbaseUndoable(v, what); // v0.43.0
  else { K.undoable(`${what}: ${+(+state[key]).toFixed(2)} → ${+v.toFixed(2)} mm.`, () => { state[key] = v; }); syncGlobals(); }
  update(); K.persist();
}
$("useWb").addEventListener("click", () => useNumber("wb", otherWb(), "Wheelbase from the Front bumper tab"));
// v0.66.0 (Gearing_Weight_Tip_Spec.md): the CG height from a tilt test, to this field's 1 mm step
$("useCg").addEventListener("click", () => {
  const w = WeightApp.cg(), say = t => { $("ioMsg").textContent = t; };
  if (!w) return say("The Weight & tip tab has no CG height yet: fix the numbers marked there.");
  const v = Math.round(w.h), was = +(+state.cg).toFixed(2), ex = w.example ? " That tab still has its example numbers, so weigh and tilt your truck first." : "";
  if (v === was) return say(`The CG height is already ${v} mm.${ex}`);
  K.undoable(`CG height from Weight & tip: ${was} → ${v} mm.${ex}`, () => { state.cg = v; }); syncGlobals(); update(); K.persist();
});
$("useTire").addEventListener("click", () => useNumber("tireD", otherTire(), "Tire diameter from the Rear bumper tab"));

/* v0.43.0 (Manuals_Findings_and_Improvements_Spec.md): Build the links. Whether the lowers reach the skid, and one link's length
   handed to the Suspension links tab. The rod-end allowance (ball centre to the end of the printed link, with a 1 mm thread gap) was
   measured on one common M4 rod end; a typed one is kept with the design, and only then, so earlier tags stay the same */
const ROD_ALLOW = 19.6;
let rodAllow = ROD_ALLOW;
const readAllow = o => typeof o.rodAllow === "number" && o.rodAllow >= 0 && o.rodAllow <= 60 ? o.rodAllow : ROD_ALLOW;
const withAllow = o => { if (rodAllow !== ROD_ALLOW) o.rodAllow = rodAllow; return o; };
// how far apart the lowers' frame ends sit along the truck, each side (one number when both sides match)
function frameGaps() {
  const f = state.front, r = state.rear, L = state.wb - f.lower.fr.u - r.lower.fr.u;
  if (!f.asym && !r.asym) return [L];
  return [L, state.wb - (f.asym ? f.lowerR : f.lower).fr.u - (r.asym ? r.lowerR : r.lower).fr.u];
}
// the Skid tab's link bolts, front to rear (null without a skid)
function skidPitch(g) { try { const two = SkidApp.current().M.linkGaps; if (two) return two.reduce((a, b) => Math.abs(b - g) < Math.abs(a - g) ? b : a); // v0.68.0: the shell has two pairs, the nearer one counts
  const x = SkidApp.current().M.bolts.map(b => b.x); return x.length > 1 ? Math.max(...x) - Math.min(...x) : null; } catch (_) { return null; } }
function reach() {
  const gaps = frameGaps(), p = skidPitch(gaps[0]), g = gaps.reduce((a, b) => p !== null && Math.abs(b - p) > Math.abs(a - p) ? b : a);
  const txt = g < 0 ? `Lower links overlap by ${f1(-g)} mm at the frame` : `Lower links meet the frame ${f1(g)} mm apart`;
  return { g, txt, ok: p === null || Math.abs(g - p) <= 2, line: p === null ? `${txt}.` : `${txt}; the Skid tab's link bolts are ${f1(p)} apart.` };
}
// every link once: left and right are listed apart only when their lengths differ
function linkList() {
  const { S } = getSims(), out = [];
  ["front", "rear"].forEach(k => { const seen = {};
    S[k].links.forEach(l => { const q = seen[l.lk]; if (q && Math.abs(q.L - l.L) < 0.05) return;
      const it = { id: `${k}.${l.lk}${q ? ".R" : ""}`, k, lk: l.lk, L: l.L, side: "" }; if (q) { q.side = ", left"; it.side = ", right"; }
      seen[l.lk] = q || it; out.push(it); }); });
  return out.map(it => Object.assign(it, { name: `${NAMES[it.k]} ${it.lk}${it.side}` }));
}
function renderSend() {
  const sel = $("sendLink"), box = $("rodAllow"), list = linkList(), was = sel.value;
  const html = list.map(l => `<option value="${l.id}">${l.name}, ${f1(l.L)} mm</option>`).join("");
  if (sel.dataset.html !== html) { sel.innerHTML = html; sel.dataset.html = html; sel.value = list.some(l => l.id === was) ? was : (list.find(l => l.id === "front.lower") || list[0]).id; }
  if (document.activeElement !== box) box.value = +rodAllow.toFixed(2);
  const l = list.find(x => x.id === sel.value), n = l ? l.L - 2 * rodAllow : 0, r = reach();
  $("reach").textContent = r.line; $("reach").classList.toggle("warnTxt", !r.ok);
  $("sendLinks").disabled = !(n >= 30);
  $("printLen").textContent = n >= 30 ? `Straight, it prints ${f1(n)} mm long: ${f1(l.L)} less ${f1(rodAllow)} at each end.` : "Too short to print with these rod ends.";
}
$("sendLink").addEventListener("change", renderSend);
$("rodAllow").addEventListener("input", () => { const v = parseFloat($("rodAllow").value); if (!(v >= 0 && v <= 60)) return; rodAllow = v; renderSend(); K.persist(); });
$("rodAllow").addEventListener("change", () => { $("rodAllow").value = +rodAllow.toFixed(2); }); // an unusable entry goes back to the one in use
$("sendLinks").addEventListener("click", () => {
  const l = linkList().find(x => x.id === $("sendLink").value); if (!l) return;
  Shell.openTab("links"); LinksApp.receive({ cc: +l.L.toFixed(1), allow: rodAllow, name: l.name });
});
/* the dock: tiles, the checks (they set the status chip) and the note */
function dockInfo() {
  if (!booted) return;
  let C, S; try { ({ C, S } = getSims()); } catch (e) { console.warn(e); return; }
  const both = fn => ["front", "rear"].map(k => { try { const v = fn(k); return v == null ? "–" : v; } catch (_) { return "–"; } }).join(" / ");
  const tile = (id, html, tip) => { const el = $(id); if (!el) return; el.querySelector(".v").innerHTML = html; if (tip) el.title = tip; };
  tile("tRc", both(k => C[k].rc == null ? null : f0(C[k].rc - hv())) + '<span class="u">mm</span>', "Roll centre height, front / rear");
  tile("tSteer", both(k => S[k].res[10] ? f2(Math.abs(S[k].res[10].effect)) : null) + '<span class="u">°</span>', "Roll steer at 10° of flex, front / rear (the axle's turn seen from above)");
  tile("tAs", both(k => S[k].res[0] && S[k].res[0].asAvg != null ? f0(S[k].res[0].asAvg) : null) + '<span class="u">%</span>', "Anti-lift (front) / anti-squat (rear)");
  tile("tLen", both(k => { const l = S[k].links.find(x => x.lk === "upper"); return l ? f1(l.L) : null; }) + '<span class="u">mm</span>', "Upper link length, rod-end centre to centre, front / rear");
  tile("tLenL", both(k => { const l = S[k].links.find(x => x.lk === "lower"); return l ? f1(l.L) : null; }) + '<span class="u">mm</span>', "Lower link length, rod-end centre to centre, front / rear");
  const first = test => Math.min(...["front", "rear"].map(k => { const n = limNum(scanLimit(S[k], test)); return n == null ? RANGE + 1 : n; }));
  const fl = Math.min(first(shockTest), first(bindTest(state.limit)), first(touchTest));
  tile("tFlex", fl > RANGE ? `±${RANGE}` : String(fl) + "", "Flex before the first limit (shocks, rod ends or tires), either side");
  { const el = $("tFlex"); if (el) el.querySelector(".v").insertAdjacentHTML("beforeend", '<span class="u">°</span>'); }
  // the report card's Problem / Check lines, both axles (the status chip counts them)
  const rows = [];
  ["front", "rear"].forEach(k => { let items = []; try { items = reportCard(k); } catch (e) { console.warn(e); }
    items.filter(it => it.st === "bad" || it.st === "watch").forEach(it => rows.push({ k, st: it.st, t: it.t, p: it.p })); });
  try { refreshBridges(); renderSend(); const r = reach(); if (!r.ok) rows.push({ st: "watch", p: r.line }); } catch (e) { console.warn(e); } // v0.43.0
  $("checks").innerHTML = rows.map(r => `<div class="chk ${r.st === "bad" ? "bad" : "warn"}"><span class="ic">${r.st === "bad" ? "✕" : "!"}</span><span class="tx">${r.k ? `${NAMES[r.k]} ${r.t.toLowerCase()}: ` : ""}${esc(r.p)}</span></div>`).join("");
  const nb = rows.filter(r => r.st === "bad").length, nw = rows.length - nb, note = $("note");
  note.className = nb ? "bad" : nw ? "warn" : "ok";
  // v0.31.0 (Unslop spec D1): the summary; the chip and the report card already say whether anything is flagged
  const lay = k => is3(k) ? "3-link + panhard" : isAsym(k) ? "4-link, uneven" : "4-link";
  note.textContent = dockNote([`Front ${lay("front")}`, `rear ${lay("rear")}`, `checked to ${f0(state.need)}° of flex`]);
  K.after();
}

/* files: the build sheet (text and CSV) and the drawing (SVG); none of them is printed, so the tag is only on the names */
const enc = s => new TextEncoder().encode(s);
const modeTxt = k => is3(k) ? "3-link + panhard" : isAsym(k) ? "4-link, uneven" : "4-link";
function inMm(fn) { const u = state.units; state.units = "mm"; try { return fn(); } finally { state.units = u; } }
function summaryLines() {
  const { C, S } = getSims(), L = [];
  ["front", "rear"].forEach(k => { const c = C[k], s = S[k], r0 = s.res[0], r10 = s.res[10];
    L.push(`${NAMES[k]} (${modeTxt(k)}): roll center ${c.rc == null ? "–" : f1(c.rc - hv()) + " mm"}, roll steer ${r10 ? f2(Math.abs(r10.effect)) + "° at 10° of flex" : "–"}, ${k === "rear" ? "anti-squat" : "anti-lift"} ${r0 && r0.asAvg != null ? f1(r0.asAvg) + " %" : "–"}`); });
  return L;
}
function sheetText() {
  return [`Link geometry ${K.tag()} (${APP_NAME} v${APP_VERSION})`, `Wheelbase ${state.wb} mm, tire Ø${state.tireD} mm, track ${state.track} mm, CG ${state.cg} mm, rod-end limit ${state.limit}°, link Ø${state.linkD} mm`, ""]
    .concat(buildText().split("\n"), [""], summaryLines(), ["", `${reach().txt}.`, `Printed links: rod-end center to center, less ${rodAllow} mm at each end (rod-end allowance).`, "Lengths are rod-end center to rod-end center. Widths are center to center across the left and right rod ends."]).join("\n") + "\n";
}
function sheetCsv() {
  const q = c => /[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c;
  return [["item", "front", "rear"]].concat(buildRows().map(r => [r[0], r[1] ?? "", r[2] ?? ""])).map(r => r.map(q).join(",")).join("\n") + "\n";
}
// the drawing on a white sheet, with its colours written in (the page's stylesheet doesn't go with the file)
const SVG_CSS = "text{font-family:Arial,Helvetica,sans-serif;font-weight:600;fill:#1E252B;paint-order:stroke;stroke:#F6F8F9;stroke-linejoin:round}.muted{fill:#5E6A74;font-weight:500}" +
  ".t-upper{fill:#1D6FD0}.t-lower{fill:#D1442B}.t-axis{fill:#A23E96}.t-warn{fill:#B86A00}.t-as{fill:#11896B}.c-as{stroke:#11896B}.c-grid{stroke:#E3E7EA}.c-line{stroke:#C3CBD2}.c-muted{stroke:#5E6A74}.c-ink{stroke:#1E252B}" +
  ".c-upper{stroke:#1D6FD0}.c-lower{stroke:#D1442B}.c-axis{stroke:#A23E96}.c-warn{stroke:#B86A00}.c-shock{stroke:#5E6A74}.f-sheet{fill:#F6F8F9}.f-tire{fill:#E8ECEF}.f-chassis{fill:#D6DCE1}.f-ink{fill:#1E252B}.f-none{fill:none}.ext{opacity:.6}.faint{opacity:.35}";
function drawingSvg() {
  if (!$("dv").innerHTML) draw();
  const s = $("dv").cloneNode(true); s.querySelectorAll(".hdl").forEach(h => h.remove());
  const vb = (s.getAttribute("viewBox") || "0 0 100 100").split(/\s+/).map(Number);
  s.removeAttribute("id"); s.removeAttribute("class"); s.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  s.setAttribute("width", Math.round(vb[2] * 2) + ""); s.setAttribute("height", Math.round(vb[3] * 2) + "");
  s.insertAdjacentHTML("afterbegin", `<style>${SVG_CSS}</style><rect x="${vb[0]}" y="${vb[1]}" width="${vb[2]}" height="${vb[3]}" fill="#F6F8F9"/>`);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<!-- Link geometry ${K.tag()}: top, side and end views at ${state.flex ? Math.abs(state.flex) + "° of flex" : "ride height"}. Units: mm. -->\n` + new XMLSerializer().serializeToString(s) + "\n";
}
function files(namesOnly) {
  const out = [{ name: K.name("linkgeo_buildsheet.txt"), kind: "txt" }, { name: K.name("linkgeo_buildsheet.csv"), kind: "csv" }, { name: K.name("linkgeo_drawing.svg"), kind: "svg" }];
  if (!namesOnly) out.forEach(f => { f.data = enc(f.kind === "txt" ? inMm(sheetText) : f.kind === "csv" ? inMm(sheetCsv) : drawingSvg()); });
  return out.map(f => Object.assign(f, { part: "geometry" }));
}
function bomLines() {
  const L = [`  Link geometry ${K.tag()}: ${modeTxt("front")} front, ${modeTxt("rear")} rear; wheelbase ${state.wb} mm, tire Ø${state.tireD} mm (nothing to print: a build sheet and a drawing)`];
  inMm(() => buildRows()).forEach(([l, f, r]) => L.push(`      ${l}: front ${f ?? "–"}, rear ${r ?? "–"}`));
  summaryLines().forEach(t => L.push("      " + t));
  return L;
}
const TYPES = { txt: "text/plain", csv: "text/csv", svg: "image/svg+xml" };
function exportFile(kind) {
  const fs = files(false); if (kind === "zip") return K.zip(fs, bomLines(), "Link geometry");
  const f = fs.find(x => x.kind === (kind || "txt")) || fs[0]; return K.download(f.data, f.name, TYPES[f.kind]);
}
$("dl").addEventListener("click", () => exportFile("txt"));

/* the set's link and design files */
const UI_KEYS = ["flex", "heave", "hm", "units", "need", "simpleSame"];
const looksLike = o => !!o && typeof o === "object" && !Array.isArray(o) && typeof o.wb === "number" && !!(o.front && o.front.lower && o.front.lower.ax);
function readP() { return clone(state); }
function getState() { const o = geomOf(state); UI_KEYS.forEach(k => { o[k] = state[k]; }); return withAllow(o); }
function designState() { return withAllow(geomOf(state)); }
function applyState(o) {
  if (!looksLike(o)) return false;
  const view = state.view; state = merge(DEFAULT, o); state.view = view; rodAllow = readAllow(o);
  if (booted) { K.quiet(); syncGlobals(); renderFields(); renderSimple(); update(); K.persist(); }
  return true;
}
function setMode(basic) { const v = basic ? "simple" : "full"; if (!booted) { state.view = v; K.setMode(!basic); return; } if (v !== state.view) setView(v); else K.setMode(!basic); }
// for the tests: the results of a design, solved here (the browser test reads the same from the frozen standalone)
function testBuild(d) { return withState(merge(DEFAULT, d), () => { const r = simsNow(), o = {};
  ["front", "rear"].forEach(k => { const c = r.C[k], s = r.S[k]; o[k] = { rc: c.rc, m: c.m, as: s.res[0] ? s.res[0].asAvg : null, steer10: s.res[10] ? s.res[10].effect : null, steer30: s.res[30] ? s.res[30].effect : null, worst0: s.res[0] ? s.res[0].worst.ang : null, lock: s.lock, solved: Object.keys(s.res).length }; });
  return o; }); }
function boot(st) {
  K.wire();
  if (st && looksLike(st)) { state = merge(DEFAULT, st); rodAllow = readAllow(st); }
  state.view = (typeof TabKit !== "undefined" && TabKit.isAdv && !TabKit.isAdv()) ? "simple" : "full";
  booted = true;
  renderTruck(); syncGlobals(); renderFields(); renderSetups(); setView(state.view);
  refreshBridges(); K.boot(); dockSoon();
}
