/* ============================================================================
   src/plate/plate-core.js — v0.10.0: the Plate tab's geometry, VERBATIM from the standalone RC Plate Generator (from
   "const TAU" up to its VIEWPORT section). The text is drawn on a canvas and traced, so it runs in a browser:
   tests/browser/standoff-links-plate-tabs.js builds the same plates here and in the frozen standalone (same bytes).
   ========================================================================== */
const TAU=Math.PI*2;

/* ============================================================
   CONSTANTS: real-world reference plate, fonts, presets
   ============================================================ */
const REAL_W=304.8, REAL_H=152.4;         // 12in x 6in US plate
const REAL_R=9.5, REAL_HOLE_D=5.5, REAL_HOLE_INSET_TOP=9, REAL_HOLE_INSET_SIDE=80;

const SCALES=[
  {label:"1/8 scale",den:8},
  {label:"1/10 scale (default)",den:10},
  {label:"1/12 scale",den:12},
  {label:"1/16 scale",den:16},
  {label:"1/18 scale",den:18},
  {label:"1/24 scale",den:24},
  {label:"— custom size (enter mm above) —",den:null}
];

const FONTS=[
  {k:"oswald",fam:"Oswald",w:700,cat:"Classic block"},
  {k:"anton",fam:"Anton",w:400,cat:"Classic block"},
  {k:"archivo",fam:"Archivo Black",w:400,cat:"Classic block"},
  {k:"passion",fam:"Passion One",w:900,cat:"Classic block"},
  {k:"bebas",fam:"Bebas Neue",w:400,cat:"Classic block"},
  {k:"teko",fam:"Teko",w:700,cat:"Tech / condensed"},
  {k:"rajdhani",fam:"Rajdhani",w:700,cat:"Tech / condensed"},
  {k:"saira",fam:"Saira Condensed",w:800,cat:"Tech / condensed"},
  {k:"racing",fam:"Racing Sans One",w:400,cat:"Motorsport"},
  {k:"blackops",fam:"Black Ops One",w:400,cat:"Stencil / military"},
  {k:"stardos",fam:"Stardos Stencil",w:700,cat:"Stencil / military"},
  {k:"special",fam:"Special Elite",w:400,cat:"Retro / novelty"},
  {k:"monoton",fam:"Monoton",w:400,cat:"Retro / novelty"}
];
const FONT_BY_KEY={}; FONTS.forEach(f=>FONT_BY_KEY[f.k]=f);

/* Style presets: colors + placeholder text "inspired by" a region's classic
   plate look. None of these reproduce an official design pixel-for-pixel —
   no state seals or exact typefaces/slogans, just a palette + layout in the
   same spirit, meant for tiny 3D-printed hobby parts. Retype the text for
   your own build; the font/colors are yours to keep or change. */
const STYLE_PRESETS=[
  {name:"Blank slate", plate:"#F2F1EC", text:"#1B1B1B", border:"#1B1B1B", orn:"none", ornPos:"bottom", ornColor:"#1B1B1B",
   font:"oswald", topFontOn:false, topFont:"oswald", top:"", mid:"ABC 1234", bottom:"", borderOn:true},
  {name:"Golden State Sunset", plate:"#1B3A6B", text:"#F4C430", border:"#F4C430", orn:"wave", ornPos:"bottom", ornColor:"#F4C430",
   font:"archivo", topFontOn:false, topFont:"oswald", top:"CALIFORNIA", mid:"8 CRWLR 1", bottom:"CRAWL COAST", borderOn:true},
  {name:"Coastal Sun", plate:"#E8722C", text:"#FFFFFF", border:"#FFFFFF", orn:"sunburst", ornPos:"corners", ornColor:"#FFD37A",
   font:"racing", topFontOn:false, topFont:"oswald", top:"FLORIDA", mid:"TRL 4X4", bottom:"TRAIL COAST", borderOn:true},
  {name:"Lone Star", plate:"#FFFFFF", text:"#101820", border:"#8A1538", orn:"star", ornPos:"top", ornColor:"#8A1538",
   font:"anton", topFontOn:false, topFont:"oswald", top:"TEXAS", mid:"BIG RIG 1", bottom:"LONE STAR TRAIL", borderOn:true},
  {name:"Empire Gold", plate:"#FFFFFF", text:"#1B2A6B", border:"#D9A441", orn:"none", ornPos:"bottom", ornColor:"#D9A441",
   font:"teko", topFontOn:false, topFont:"oswald", top:"NEW YORK", mid:"SCL 2026", bottom:"EMPIRE CRAWLER", borderOn:true},
  {name:"Garden Bloom", plate:"#F6E6A0", text:"#2F5233", border:"#2F5233", orn:"diamondstrip", ornPos:"bottom", ornColor:"#2F5233",
   font:"rajdhani", topFontOn:false, topFont:"oswald", top:"NEW JERSEY", mid:"GDN 4X4", bottom:"GARDEN CRAWL", borderOn:true},
  {name:"Peach Blush", plate:"#FBD9B0", text:"#4A6741", border:"#4A6741", orn:"none", ornPos:"bottom", ornColor:"#4A6741",
   font:"saira", topFontOn:false, topFont:"oswald", top:"GEORGIA", mid:"PCH 1234", bottom:"RIDGE RUNNER", borderOn:true},
  {name:"Bluegrass Ridge", plate:"#3E6B8A", text:"#FFFFFF", border:"#FFFFFF", orn:"ridge", ornPos:"bottom", ornColor:"#DCEEF5",
   font:"oswald", topFontOn:false, topFont:"oswald", top:"KENTUCKY", mid:"BLU 4X4", bottom:"BLUE RIDGE TRAIL", borderOn:true},
  {name:"Silver Sands", plate:"#C9CDD3", text:"#1A1A1A", border:"#1A1A1A", orn:"none", ornPos:"bottom", ornColor:"#1A1A1A",
   font:"blackops", topFontOn:false, topFont:"oswald", top:"NEVADA", mid:"SLV RIG 1", bottom:"DESERT RATED", borderOn:true},
  {name:"Copper Canyon", plate:"#B85C2E", text:"#F5E6C8", border:"#F5E6C8", orn:"sunburst", ornPos:"corners", ornColor:"#F5A25D",
   font:"stardos", topFontOn:false, topFont:"oswald", top:"ARIZONA", mid:"CNY 4X4", bottom:"CANYON CRAWLER", borderOn:true},
  {name:"Bayou Night", plate:"#3B1F4D", text:"#E8C766", border:"#E8C766", orn:"none", ornPos:"bottom", ornColor:"#E8C766",
   font:"passion", topFontOn:false, topFont:"oswald", top:"LOUISIANA", mid:"BYU 1234", bottom:"BAYOU CRAWLER", borderOn:true},
  {name:"Rocky Overlook", plate:"#EDEDE7", text:"#1F3B2C", border:"#1F3B2C", orn:"ridge", ornPos:"top", ornColor:"#8FAE94",
   font:"teko", topFontOn:false, topFont:"oswald", top:"COLORADO", mid:"RKY 4X4", bottom:"SUMMIT TRAIL", borderOn:true},
  {name:"Retro Neon (novelty)", plate:"#141018", text:"#FF3DAE", border:"#3DDCFF", orn:"none", ornPos:"bottom", ornColor:"#3DDCFF",
   font:"monoton", topFontOn:false, topFont:"oswald", top:"NIGHT RUN", mid:"NEON 1", bottom:"NIGHT CRAWLER", borderOn:true},
  {name:"Blackout (KS-style)", plate:"#0A0A0A", text:"#FFFFFF", border:"#FFFFFF", orn:"none", ornPos:"bottom", ornColor:"#FFFFFF",
   font:"oswald", topFontOn:false, topFont:"oswald", top:"KANSAS", mid:"BLK OUT 1", bottom:"SUNFLOWER TRAIL", borderOn:true}
];

const DENSITY={PLA:1.24,PETG:1.27,ABS:1.04,TPU:1.21};

/* ============================================================
   RASTER HELPERS
   The whole plate — outline, holes, border, ornament, text — is built by
   one technique: draw the feature in white on a black offscreen canvas,
   threshold it to a binary mask, decompose the mask into a small set of
   maximal rectangles (greedy scanline merge), and extrude each rectangle
   into a watertight box from Z=0 up to that feature's own height. Adjacent
   independent boxes need no boolean union — like the reference insert
   designer's separate ribbons/rings, a slicer resolves overlapping/adjacent
   manifold solids into one printed part from their combined silhouette.
   Letter counters (the hole in "O", "A", "B"...) fall out for free: canvas
   fillText already renders them as background, not filled.
   ============================================================ */

/* adds one rounded-rect subpath to ctx's CURRENT path (caller controls
   beginPath — two calls back-to-back with no beginPath between them is how
   the border ring below builds its outer+inner evenodd donut) */
function roundRectPath(ctx,x,y,w,h,r){
  r=Math.max(0,Math.min(r,w/2,h/2));
  ctx.moveTo(x+r,y);
  ctx.lineTo(x+w-r,y);
  ctx.arcTo(x+w,y,x+w,y+r,r);
  ctx.lineTo(x+w,y+h-r);
  ctx.arcTo(x+w,y+h,x+w-r,y+h,r);
  ctx.lineTo(x+r,y+h);
  ctx.arcTo(x,y+h,x,y+h-r,r);
  ctx.lineTo(x,y+r);
  ctx.arcTo(x,y,x+r,y,r);
  ctx.closePath();
}

function makeCanvas(w,h){
  const c=document.createElement("canvas"); c.width=Math.max(1,w); c.height=Math.max(1,h);
  return c;
}
function maskFromCtx(ctx,W,H){
  const data=ctx.getImageData(0,0,W,H).data, mask=new Uint8Array(W*H);
  for(let i=0,p=0;i<W*H;i++,p+=4) mask[i]=data[p]>128?1:0;
  return mask;
}

/* greedy scanline rectangle decomposition of a binary WxH mask */
function greedyRects(mask,W,H){
  const visited=new Uint8Array(W*H), rects=[];
  for(let y=0;y<H;y++){
    let x=0;
    while(x<W){
      const idx=y*W+x;
      if(!mask[idx]||visited[idx]){ x++; continue; }
      let w=1;
      while(x+w<W && mask[y*W+x+w] && !visited[y*W+x+w]) w++;
      let h=1;
      outer: while(y+h<H){
        for(let k=0;k<w;k++){
          const jdx=(y+h)*W+x+k;
          if(!mask[jdx]||visited[jdx]) break outer;
        }
        h++;
      }
      for(let yy=y;yy<y+h;yy++) for(let xx=x;xx<x+w;xx++) visited[yy*W+xx]=1;
      rects.push({x0:x,y0:y,x1:x+w,y1:y+h});
      x+=w;
    }
  }
  return rects;
}

function hexToRGB(hex){
  const n=parseInt(hex.slice(1),16);
  return [((n>>16)&255)/255, ((n>>8)&255)/255, (n&255)/255];
}

/* a right-handed watertight box, outward-facing CCW winding on every face
   (needed so exportSTL's cross-product normals point out, not in). boxVerts
   returns the flat 36-vertex/108-number list once; emitBox (combined
   preview/STL mesh) and the per-level arrays used by the 3MF exporter both
   just copy from it, so there is exactly one place the face winding lives. */
function boxVerts(x0,x1,y0,y1,z0,z1){
  const V=[];
  const push=(x,y,z)=>V.push(x,y,z);
  const tri=(A,B,C)=>{ push(A[0],A[1],A[2]); push(B[0],B[1],B[2]); push(C[0],C[1],C[2]); };
  tri([x0,y0,z0],[x0,y1,z0],[x1,y1,z0]); tri([x0,y0,z0],[x1,y1,z0],[x1,y0,z0]); // -Z
  tri([x0,y0,z1],[x1,y0,z1],[x1,y1,z1]); tri([x0,y0,z1],[x1,y1,z1],[x0,y1,z1]); // +Z
  tri([x0,y0,z0],[x0,y0,z1],[x0,y1,z1]); tri([x0,y0,z0],[x0,y1,z1],[x0,y1,z0]); // -X
  tri([x1,y0,z0],[x1,y1,z0],[x1,y1,z1]); tri([x1,y0,z0],[x1,y1,z1],[x1,y0,z1]); // +X
  tri([x0,y0,z0],[x1,y0,z0],[x1,y0,z1]); tri([x0,y0,z0],[x1,y0,z1],[x0,y0,z1]); // -Y
  tri([x0,y1,z0],[x0,y1,z1],[x1,y1,z1]); tri([x0,y1,z0],[x1,y1,z1],[x1,y1,z0]); // +Y
  return V;
}
function emitBox(pos,col,x0,x1,y0,y1,z0,z1,c){
  const V=boxVerts(x0,x1,y0,y1,z0,z1);
  for(let i=0;i<V.length;i+=3){ pos.push(V[i],V[i+1],V[i+2]); col.push(c[0],c[1],c[2]); }
}

/* ============================================================
   TEXT LAYOUT
   Auto-fits a single line into a box (mm, converted to px by the caller)
   with a closed-form solve instead of a search: character widths scale
   linearly with font size, so one reference measurement gives the ratio.
   ============================================================ */
function fitLine(ctx,text,family,weight,boxW,boxH,fillFrac,letterSpaceEm){
  if(!text) return null;
  const REF=200;
  ctx.font=`${weight} ${REF}px "${family}"`;
  const chars=Array.from(text);
  let wRef=0; for(const c of chars) wRef+=ctx.measureText(c).width;
  const n=chars.length;
  const k=wRef/REF + letterSpaceEm*Math.max(0,n-1);
  let fontPx=(boxW*fillFrac)/Math.max(k,1e-6);
  const capRatio=0.72;
  fontPx=Math.min(fontPx,(boxH*fillFrac)/capRatio);
  fontPx=Math.max(fontPx,0.5);
  return {fontPx,chars,totalW:fontPx*k};
}
function drawFittedLine(ctx,text,family,weight,cxp,cyp,boxW,boxH,fillFrac,letterSpaceEm,color){
  const fit=fitLine(ctx,text,family,weight,boxW,boxH,fillFrac,letterSpaceEm);
  if(!fit) return null;
  const {fontPx,chars,totalW}=fit;
  ctx.font=`${weight} ${fontPx}px "${family}"`;
  ctx.textBaseline="middle"; ctx.textAlign="left"; ctx.fillStyle=color;
  const spacingPx=letterSpaceEm*fontPx;
  let x=cxp-totalW/2;
  for(const c of chars){ ctx.fillText(c,x,cyp); x+=ctx.measureText(c).width+spacingPx; }
  return fontPx;
}

/* ============================================================
   ORNAMENTS — simple parametric shapes, not traced from any real emblem
   ============================================================ */
function drawPointShape(ctx,type,cx,cy,R){
  if(type==="sunburst"){
    const rays=10, rIn=R*0.42;
    ctx.beginPath();
    for(let i=0;i<rays*2;i++){
      const a=Math.PI*i/rays, r=(i%2===0)?R:rIn;
      const x=cx+r*Math.cos(a), y=cy+r*Math.sin(a);
      i?ctx.lineTo(x,y):ctx.moveTo(x,y);
    }
    ctx.closePath(); ctx.fill();
  } else if(type==="star"){
    const pts=5, rIn=R*0.45;
    ctx.beginPath();
    for(let i=0;i<pts*2;i++){
      const a=-Math.PI/2+Math.PI*i/pts, r=(i%2===0)?R:rIn;
      const x=cx+r*Math.cos(a), y=cy+r*Math.sin(a);
      i?ctx.lineTo(x,y):ctx.moveTo(x,y);
    }
    ctx.closePath(); ctx.fill();
  } else if(type==="skull"){
    ctx.save();
    // cranium + jaw
    ctx.beginPath();
    ctx.arc(cx,cy-R*0.12,R*0.62,Math.PI,0,false);
    ctx.lineTo(cx+R*0.5,cy+R*0.25);
    ctx.quadraticCurveTo(cx+R*0.35,cy+R*0.55,cx,cy+R*0.55);
    ctx.quadraticCurveTo(cx-R*0.35,cy+R*0.55,cx-R*0.5,cy+R*0.25);
    ctx.closePath(); ctx.fill();
    // eye + nose holes (cut)
    ctx.fillStyle="#000";
    ctx.beginPath(); ctx.ellipse(cx-R*0.22,cy-R*0.05,R*0.16,R*0.2,0,0,TAU); ctx.fill();
    ctx.beginPath(); ctx.ellipse(cx+R*0.22,cy-R*0.05,R*0.16,R*0.2,0,0,TAU); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx,cy+R*0.05); ctx.lineTo(cx-R*0.08,cy+R*0.22); ctx.lineTo(cx+R*0.08,cy+R*0.22); ctx.closePath(); ctx.fill();
    for(let i=-2;i<=2;i++) ctx.fillRect(cx+i*R*0.14-R*0.02,cy+R*0.36,R*0.04,R*0.13);
    // crossbones
    ctx.fillStyle="#fff";
    const boneLen=R*0.9, boneW=R*0.12, capR=R*0.14;
    for(const ang of [Math.PI/4,-Math.PI/4]){
      ctx.save(); ctx.translate(cx,cy+R*0.62); ctx.rotate(ang);
      ctx.fillRect(-boneLen/2,-boneW/2,boneLen,boneW);
      ctx.beginPath(); ctx.arc(-boneLen/2,0,capR,0,TAU); ctx.fill();
      ctx.beginPath(); ctx.arc(boneLen/2,0,capR,0,TAU); ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  } else if(type==="checkerflag"){
    ctx.save();
    const fw=R*1.7,fh=R*1.1,cols=6,rows=4,cw=fw/cols,ch=fh/rows;
    const x0=cx-fw/2,y0=cy-fh/2;
    for(let r=0;r<rows;r++) for(let c=0;c<cols;c++) if((r+c)%2===0) ctx.fillRect(x0+c*cw,y0+r*ch,cw,ch);
    ctx.restore();
  } else if(type==="football"){
    ctx.save();
    ctx.translate(cx,cy); ctx.rotate(-Math.PI/12);
    ctx.beginPath(); ctx.ellipse(0,0,R*0.95,R*0.55,0,0,TAU); ctx.fill();
    ctx.fillStyle="#000";
    ctx.fillRect(-R*0.8,-R*0.05,R*1.6,R*0.1);
    for(let i=-1;i<=1;i++) ctx.fillRect(i*R*0.35-R*0.015,-R*0.16,R*0.03,R*0.2);
    ctx.restore();
  } else if(type==="basketball"){
    ctx.save();
    ctx.beginPath(); ctx.arc(cx,cy,R*0.95,0,TAU); ctx.fill();
    ctx.fillStyle="#000";
    const t=R*0.08, segHalf=R*0.77;
    ctx.fillRect(cx-t/2,cy-segHalf,t,segHalf*2);
    ctx.fillRect(cx-segHalf,cy-t/2,segHalf*2,t);
    ctx.restore();
  } else if(type==="car"){
    ctx.save();
    const bw=R*1.9, bh=R*0.75, bx0=cx-bw/2;
    ctx.beginPath();
    ctx.moveTo(bx0,cy+bh*0.5);
    ctx.lineTo(bx0,cy+bh*0.05);
    ctx.lineTo(bx0+bw*0.18,cy-bh*0.05);
    ctx.lineTo(bx0+bw*0.32,cy-bh*0.55);
    ctx.lineTo(bx0+bw*0.68,cy-bh*0.55);
    ctx.lineTo(bx0+bw*0.82,cy-bh*0.05);
    ctx.lineTo(bx0+bw,cy+bh*0.05);
    ctx.lineTo(bx0+bw,cy+bh*0.5);
    ctx.closePath(); ctx.fill();
    const wheelR=bh*0.42;
    ctx.beginPath(); ctx.arc(bx0+bw*0.24,cy+bh*0.5,wheelR,0,TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(bx0+bw*0.76,cy+bh*0.5,wheelR,0,TAU); ctx.fill();
    ctx.restore();
  } else if(type==="crawler"){
    ctx.save();
    // lifted chassis + cab, big wheels well clear of the body — a monster
    // truck / rock crawler silhouette rather than a street car's
    const bw=R*1.9, bh=R*0.5, cwheelR=R*0.48;
    const axleY=cy+R*0.45, bodyBot=axleY-cwheelR*0.55, bodyTop=bodyBot-bh, bx0=cx-bw/2;
    ctx.beginPath();
    ctx.moveTo(bx0,bodyBot);
    ctx.lineTo(bx0,bodyBot-bh*0.35);
    ctx.lineTo(bx0+bw*0.22,bodyBot-bh*0.55);
    ctx.lineTo(bx0+bw*0.34,bodyTop);
    ctx.lineTo(bx0+bw*0.66,bodyTop);
    ctx.lineTo(bx0+bw*0.78,bodyBot-bh*0.55);
    ctx.lineTo(bx0+bw,bodyBot-bh*0.35);
    ctx.lineTo(bx0+bw,bodyBot);
    ctx.closePath(); ctx.fill();
    // roll bar over the cab
    ctx.strokeStyle="#fff"; ctx.lineWidth=R*0.09;
    ctx.beginPath(); ctx.arc(cx,bodyTop+R*0.05,bw*0.17,Math.PI,0); ctx.stroke();
    // big wheels with hub cutouts so they read as wheels, not solid discs
    ctx.beginPath(); ctx.arc(bx0+bw*0.22,axleY,cwheelR,0,TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(bx0+bw*0.78,axleY,cwheelR,0,TAU); ctx.fill();
    ctx.fillStyle="#000";
    ctx.beginPath(); ctx.arc(bx0+bw*0.22,axleY,cwheelR*0.42,0,TAU); ctx.fill();
    ctx.beginPath(); ctx.arc(bx0+bw*0.78,axleY,cwheelR*0.42,0,TAU); ctx.fill();
    ctx.restore();
  } else if(type==="flame"){
    ctx.save();
    const flamePath=(sc,ox,oy)=>{
      ctx.beginPath();
      ctx.moveTo(cx+ox,cy+oy+R*0.92*sc);
      ctx.bezierCurveTo(cx+ox-R*0.62*sc,cy+oy+R*0.4*sc,cx+ox-R*0.5*sc,cy+oy-R*0.18*sc,cx+ox-R*0.12*sc,cy+oy-R*0.6*sc);
      ctx.bezierCurveTo(cx+ox-R*0.02*sc,cy+oy-R*0.3*sc,cx+ox+R*0.2*sc,cy+oy-R*0.22*sc,cx+ox+R*0.08*sc,cy+oy-R*0.68*sc);
      ctx.bezierCurveTo(cx+ox+R*0.58*sc,cy+oy-R*0.22*sc,cx+ox+R*0.6*sc,cy+oy+R*0.32*sc,cx+ox,cy+oy+R*0.92*sc);
      ctx.closePath();
    };
    flamePath(1,0,0); ctx.fill();
    ctx.fillStyle="#000";
    flamePath(0.52,R*0.06,R*0.18); ctx.fill();
    ctx.restore();
  } else if(type==="wrench"){
    ctx.save();
    ctx.translate(cx,cy); ctx.rotate(-Math.PI/6);
    const barLen=R*1.5,barW=R*0.22,headR=R*0.4;
    ctx.fillRect(-barLen/2,-barW/2,barLen,barW);
    for(const sx of [-1,1]){
      const hx=sx*barLen/2;
      ctx.beginPath();
      for(let i=0;i<6;i++){ const a=TAU*i/6,x=hx+headR*Math.cos(a),y=headR*Math.sin(a); i?ctx.lineTo(x,y):ctx.moveTo(x,y); }
      ctx.closePath(); ctx.fill();
    }
    ctx.fillStyle="#000";
    for(const sx of [-1,1]){
      const hx=sx*barLen/2;
      ctx.beginPath();
      for(let i=0;i<6;i++){ const a=TAU*i/6+Math.PI/6,x=hx+headR*0.55*Math.cos(a),y=headR*0.55*Math.sin(a); i?ctx.lineTo(x,y):ctx.moveTo(x,y); }
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  } else if(type==="pawprint"){
    ctx.save();
    ctx.beginPath(); ctx.ellipse(cx,cy+R*0.25,R*0.5,R*0.4,0,0,TAU); ctx.fill();
    const toeR=R*0.22, toePos=[[-0.55,-0.35],[-0.2,-0.6],[0.2,-0.6],[0.55,-0.35]];
    for(const [tx,ty] of toePos){ ctx.beginPath(); ctx.ellipse(cx+tx*R,cy+ty*R,toeR,toeR*1.15,0,0,TAU); ctx.fill(); }
    ctx.restore();
  } else if(type==="bolt"){
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(cx+R*0.15,cy-R*0.9);
    ctx.lineTo(cx-R*0.35,cy+R*0.05);
    ctx.lineTo(cx-R*0.05,cy+R*0.05);
    ctx.lineTo(cx-R*0.2,cy+R*0.9);
    ctx.lineTo(cx+R*0.45,cy-R*0.15);
    ctx.lineTo(cx+R*0.1,cy-R*0.15);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  } else if(type==="anchor"){
    ctx.save();
    // ring — a filled donut, sturdier to print than a thin stroked circle
    const ringCy=cy-R*0.62, ringOut=R*0.24, ringIn=R*0.13;
    ctx.beginPath();
    ctx.arc(cx,ringCy,ringOut,0,TAU);
    ctx.arc(cx,ringCy,ringIn,0,TAU,true);
    ctx.fill("evenodd");
    // shaft + stock
    ctx.fillRect(cx-R*0.09,cy-R*0.42,R*0.18,R*1.05);
    ctx.fillRect(cx-R*0.42,cy-R*0.28,R*0.84,R*0.14);
    // flukes — filled hook flares at the base, one each side
    const baseY=cy+R*0.6;
    for(const s of [-1,1]){
      ctx.beginPath();
      ctx.moveTo(cx+s*R*0.09,baseY-R*0.05);
      ctx.lineTo(cx+s*R*0.65,baseY+R*0.32);
      ctx.lineTo(cx+s*R*0.42,baseY+R*0.42);
      ctx.lineTo(cx+s*R*0.05,baseY+R*0.12);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}
function drawBandShape(ctx,type,x0,x1,ymid,h){
  if(type==="wave"){
    const cycles=Math.max(2,Math.round((x1-x0)/(h*3))), N=90;
    ctx.beginPath();
    for(let i=0;i<=N;i++){ const t=i/N,x=x0+(x1-x0)*t, y=ymid-h*0.4*Math.sin(TAU*cycles*t)-h*0.5;
      i?ctx.lineTo(x,y):ctx.moveTo(x,y); }
    for(let i=N;i>=0;i--){ const t=i/N,x=x0+(x1-x0)*t, y=ymid-h*0.4*Math.sin(TAU*cycles*t)+h*0.5; ctx.lineTo(x,y); }
    ctx.closePath(); ctx.fill();
  } else if(type==="diamondstrip"){
    const n=Math.max(3,Math.round((x1-x0)/(h*1.6)));
    for(let i=0;i<n;i++){
      const cx=x0+(x1-x0)*(i+0.5)/n;
      ctx.save(); ctx.translate(cx,ymid); ctx.rotate(Math.PI/4);
      ctx.fillRect(-h*0.32,-h*0.32,h*0.64,h*0.64);
      ctx.restore();
    }
  } else if(type==="ridge"){
    const peaks=Math.max(3,Math.round((x1-x0)/(h*2.4)));
    ctx.beginPath(); ctx.moveTo(x0,ymid+h*0.5);
    for(let i=0;i<=peaks*2;i++){
      const t=i/(peaks*2), x=x0+(x1-x0)*t, y=(i%2===0)?ymid+h*0.5:ymid-h*0.5;
      ctx.lineTo(x,y);
    }
    ctx.lineTo(x1,ymid+h*0.5); ctx.closePath(); ctx.fill();
  }
}

/* Finest enclosed void/wall each icon draws, as a fraction of its own Size
   (R) — read straight off the constants in drawPointShape above (teeth
   notch width, seam gap, hex-socket wall, etc). Icons built from big solid
   fills with no thin cuts (car, flame's not, pawprint, bolt) are left out —
   nothing in them is small enough to be nozzle-limited before the icon
   itself is. Used to warn when a chosen nozzle can't resolve an icon's
   detail, and to suggest a better one. */
const ICON_MIN_RATIO={
  skull:0.04,        // jaw teeth notch width
  checkerflag:0.28,  // one checkerboard square
  football:0.03,     // lace tick width
  basketball:0.08,   // seam gap width
  wrench:0.18,       // hex socket wall thickness
  anchor:0.11,        // ring wall thickness
  flame:0.12,         // gap between the outer and inner flame outline
  crawler:0.09        // roll bar stroke width
};
const ICON_LABEL={
  skull:"skull & crossbones", checkerflag:"checkered flag", football:"football",
  basketball:"basketball", car:"car silhouette", flame:"flame", wrench:"wrench",
  pawprint:"paw print", bolt:"lightning bolt", anchor:"anchor", crawler:"crawler truck",
  sunburst:"sunburst", star:"star", wave:"wave band", diamondstrip:"diamond strip", ridge:"mountain ridge"
};
function ornamentFinestFeatureMM(P){
  if(P.ornament==="none") return null;
  const ratio=ICON_MIN_RATIO[P.ornament];
  return ratio!=null ? P.ornamentSize*ratio : null;
}
function borderLineMM(P){
  return P.borderOn ? (P.borderStyle==="double"?P.borderWidth*0.38:P.borderWidth) : null;
}
// common small-nozzle sizes, descending — matches the Nozzle diameter select
const NOZZLE_STOPS=[0.8,0.6,0.4,0.2];
// rule of thumb: a nozzle can lay a wall/gap down cleanly once the feature
// is comfortably wider than the nozzle itself (~1.2x), not just equal to it
function recommendedNozzleMM(finestMM){
  if(finestMM==null) return 0.4; // nothing fine in play — the standard nozzle is fine
  for(const nz of NOZZLE_STOPS){ if(finestMM>=nz*1.2) return nz; }
  return null; // finer than even a 0.2mm hobby nozzle comfortably resolves
}

/* ============================================================
   LAYOUT — pure mm math, shared by geometry build and the plan preview
   ============================================================ */
function computeLayout(P){
  // clearance beyond the border's own footprint — scales with plate size
  // instead of a flat mm constant, so it stays proportionate at every scale
  // and doesn't eat most of the plate on small/short plates
  const pad=Math.max(0.35,Math.min(1.0,P.plateH*0.05));
  let margin=(P.borderOn?P.borderInset+P.borderWidth:0)+pad;
  // guard tiny scales: border+padding must never eat the whole plate
  margin=Math.min(margin,P.plateH*0.35,P.plateW*0.35);
  const cxL=-P.plateW/2+margin, cxR=P.plateW/2-margin;
  const cyT=P.plateH/2-margin, cyB=-P.plateH/2+margin;
  const contentH=Math.max(0.1,cyT-cyB);
  const bandTopH=contentH*0.22, bandBotH=contentH*0.22, gap=contentH*0.025;
  const bandMidH=Math.max(0.1,contentH-bandTopH-bandBotH-2*gap);
  const bandTop=[cyT-bandTopH,cyT];
  const bandMid=[bandTop[0]-gap-bandMidH,bandTop[0]-gap];
  const bandBot=[cyB,bandMid[0]-gap];
  return {margin,cxL,cxR,cyT,cyB,bandTop,bandMid,bandBot};
}
function holePositions(P){
  if(P.holeCount===0) return [];
  const hx=P.plateW/2-P.holeInsetSide, hy=P.plateH/2-P.holeInsetTop;
  if(P.holeCount===2) return [[-hx,hy],[hx,hy]];
  return [[-hx,hy],[hx,hy],[-hx,-hy],[hx,-hy]];
}
function clampRelief(th,mode,val){
  if(mode==="emboss") return th+Math.max(0.05,val);
  if(mode==="engrave") return Math.max(th*0.15,th-val);
  return th; // flush — color only, no relief
}
function bandBox(L,y0mm,y1mm){ return {x0:L.cxL,x1:L.cxR,y0:y0mm,y1:y1mm}; }

/* ============================================================
   GEOMETRY BUILD — the single pass that produces both the extruded 3D
   mesh (pos+color, non-indexed triangle soup like the reference file) and
   the flat mm rectangles used to draw the 2D plan view, so the two views
   can never drift out of sync with each other or with the exported STL.
   ============================================================ */
const POINT_ORNAMENTS=new Set(["sunburst","star","skull","checkerflag","football","basketball","car","crawler","flame","wrench","pawprint","bolt","anchor"]);
function ornamentAnchor(P,L,res,toPx){
  const isPoint=POINT_ORNAMENTS.has(P.ornament);
  if(isPoint){
    // point icons sit inside the text band itself — a star peeking through
    // the state name (Lone Star-style) is a feature, not a collision
    const yMap={top:(L.bandTop[0]+L.bandTop[1])/2, bottom:(L.bandBot[0]+L.bandBot[1])/2, center:(L.bandMid[0]+L.bandMid[1])/2};
    if(P.ornamentPos==="corners"){
      const y=(L.bandTop[0]+L.bandTop[1])/2;
      return {point:true,pts:[toPx(L.cxL+P.ornamentSize*0.9,y),toPx(L.cxR-P.ornamentSize*0.9,y)]};
    }
    const y=yMap[P.ornamentPos]!=null?yMap[P.ornamentPos]:yMap.bottom;
    return {point:true,pts:[toPx(0,y)]};
  }
  // band shapes (wave/ridge/diamond strip) live in the quiet margin strip
  // between the text content and the border, so they never fight a text
  // line for the same pixels
  const yTopBand=P.plateH/2-L.margin*0.5, yBotBand=-P.plateH/2+L.margin*0.5;
  const yMap={top:yTopBand, bottom:yBotBand, center:(L.bandMid[0]+L.bandMid[1])/2, corners:yTopBand};
  const y=yMap[P.ornamentPos]!=null?yMap[P.ornamentPos]:yBotBand;
  const a=toPx(L.cxL,y), b=toPx(L.cxR,y);
  return {point:false,x0:a[0],x1:b[0],ymid:(a[1]+b[1])/2};
}

function buildMasks(P,res){
  const Wpx=Math.max(4,Math.round(P.plateW*res)), Hpx=Math.max(4,Math.round(P.plateH*res));
  const toPx=(xmm,ymm)=>[Wpx/2+xmm*res, Hpx/2-ymm*res];
  const L=computeLayout(P);

  // PLATE: rounded rect minus mounting holes
  const pc=makeCanvas(Wpx,Hpx), px=pc.getContext("2d",{willReadFrequently:true});
  px.fillStyle="#000"; px.fillRect(0,0,Wpx,Hpx);
  px.fillStyle="#fff"; px.beginPath(); roundRectPath(px,0,0,Wpx,Hpx,P.cornerR*res); px.fill();
  if(P.holeCount>0){
    px.fillStyle="#000";
    for(const [hx,hy] of holePositions(P)){
      const [cx,cy]=toPx(hx,hy);
      px.beginPath(); px.arc(cx,cy,P.holeD/2*res,0,TAU); px.fill();
    }
  }
  const plateMask=maskFromCtx(px,Wpx,Hpx);

  // TEXT: three fitted lines, any curated Google Font
  const tc=makeCanvas(Wpx,Hpx), tx=tc.getContext("2d",{willReadFrequently:true});
  tx.fillStyle="#000"; tx.fillRect(0,0,Wpx,Hpx);
  let minFontPx=Infinity;
  const mainFont=FONT_BY_KEY[P.font], topFontDef=(P.topFontOn&&P.topFont)?FONT_BY_KEY[P.topFont]:mainFont;
  const drawBand=(text,font,y0mm,y1mm,scalePct,centerYmm)=>{
    if(!text) return;
    const p0=toPx(L.cxL,y0mm), p1=toPx(L.cxR,y1mm); // p0 = bottom-left px, p1 = top-right px
    const boxW=p1[0]-p0[0], boxH=p0[1]-p1[1]; // pixel-y grows downward, so bottom(y0) - top(y1) is positive
    const cyp=centerYmm!=null?toPx(0,centerYmm)[1]:(p0[1]+p1[1])/2;
    const f=drawFittedLine(tx,text.toUpperCase(),font.fam,font.w,(p0[0]+p1[0])/2,cyp,boxW,boxH,scalePct/100,P.letterSpace,"#fff");
    if(f!=null) minFontPx=Math.min(minFontPx,f);
  };
  // the main line re-centers into whatever content height is actually in
  // use — if the top and/or bottom lines are empty, it isn't left sitting
  // in its normal band offset toward unused space
  const midTopEdge=P.topText?L.bandMid[1]:L.cyT, midBotEdge=P.bottomText?L.bandMid[0]:L.cyB;
  const midCenterY=(midTopEdge+midBotEdge)/2;
  drawBand(P.topText,topFontDef,L.bandTop[0],L.bandTop[1],P.topTextScale);
  drawBand(P.midText,mainFont,L.bandMid[0],L.bandMid[1],P.midTextScale,midCenterY);
  drawBand(P.bottomText,mainFont,L.bandBot[0],L.bandBot[1],P.bottomTextScale);
  const textMask=maskFromCtx(tx,Wpx,Hpx);

  // BORDER: several selectable frame styles, all built on the same rounded-rect
  // ring primitive so they share the inset/width sliders intuitively
  let borderMask=null;
  if(P.borderOn){
    const bc=makeCanvas(Wpx,Hpx), bx=bc.getContext("2d",{willReadFrequently:true});
    bx.fillStyle="#000"; bx.fillRect(0,0,Wpx,Hpx); bx.fillStyle="#fff";
    const inset=P.borderInset*res, w=P.borderWidth*res;
    const ring=(ins,rw)=>{
      const rO=Math.max(0,P.cornerR*res-ins);
      bx.fillStyle="#fff";
      bx.beginPath();
      roundRectPath(bx,ins,ins,Wpx-2*ins,Hpx-2*ins,rO);
      const rI=Math.max(0,rO-rw);
      roundRectPath(bx,ins+rw,ins+rw,Wpx-2*(ins+rw),Hpx-2*(ins+rw),rI);
      bx.fill("evenodd");
    };
    const style=P.borderStyle||"solid";
    if(style==="double"){
      const w1=w*0.38, gap=w*0.24, w2=w*0.38;
      ring(inset,w1);
      ring(inset+w1+gap,w2);
    } else if(style==="dashed"){
      ring(inset,w);
      const rO=Math.max(0,P.cornerR*res-inset);
      const x0=inset,y0=inset,x1=Wpx-inset,y1=Hpx-inset;
      const dashLen=Math.max(w*1.4,res*0.8), gapLen=Math.max(w*1.0,res*0.6), period=dashLen+gapLen;
      bx.fillStyle="#000";
      for(let x=x0+rO;x<x1-rO-period;x+=period){
        const gx=x+dashLen;
        bx.fillRect(gx,y0-1,gapLen,w+2);
        bx.fillRect(gx,y1-w-1,gapLen,w+2);
      }
      for(let y=y0+rO;y<y1-rO-period;y+=period){
        const gy=y+dashLen;
        bx.fillRect(x0-1,gy,w+2,gapLen);
        bx.fillRect(x1-w-1,gy,w+2,gapLen);
      }
    } else if(style==="brackets"){
      const armLen=Math.min(Wpx,Hpx)*0.22;
      bx.fillStyle="#fff";
      const corners=[[inset,inset,1,1],[Wpx-inset,inset,-1,1],[inset,Hpx-inset,1,-1],[Wpx-inset,Hpx-inset,-1,-1]];
      for(const [cx,cy,sx,sy] of corners){
        const hx0=Math.min(cx,cx+sx*armLen), hx1=Math.max(cx,cx+sx*armLen);
        const hy0=Math.min(cy,cy+sy*w), hy1=Math.max(cy,cy+sy*w);
        bx.fillRect(hx0,hy0,hx1-hx0,hy1-hy0);
        const vx0=Math.min(cx,cx+sx*w), vx1=Math.max(cx,cx+sx*w);
        const vy0=Math.min(cy,cy+sy*armLen), vy1=Math.max(cy,cy+sy*armLen);
        bx.fillRect(vx0,vy0,vx1-vx0,vy1-vy0);
      }
    } else { // solid
      ring(inset,w);
    }
    borderMask=maskFromCtx(bx,Wpx,Hpx);
  }

  // ORNAMENT: one parametric shape, placed by the same band layout
  let ornMask=null;
  if(P.ornament!=="none"){
    const oc=makeCanvas(Wpx,Hpx), ox=oc.getContext("2d",{willReadFrequently:true});
    ox.fillStyle="#000"; ox.fillRect(0,0,Wpx,Hpx); ox.fillStyle="#fff";
    const a=ornamentAnchor(P,L,res,toPx);
    if(a.point) for(const [cx,cy] of a.pts) drawPointShape(ox,P.ornament,cx,cy,P.ornamentSize*res);
    else drawBandShape(ox,P.ornament,a.x0,a.x1,a.ymid,P.ornamentSize*res);
    ornMask=maskFromCtx(ox,Wpx,Hpx);
  }

  return {Wpx,Hpx,plateMask,textMask,borderMask,ornMask,minFontMM:(minFontPx===Infinity?null:minFontPx/res)};
}

function buildPlate(P,res){
  const {Wpx,Hpx,plateMask,textMask,borderMask,ornMask,minFontMM}=buildMasks(P,res);
  const N=Wpx*Hpx, level=new Uint8Array(N);
  for(let i=0;i<N;i++){
    if(!plateMask[i]){ level[i]=255; continue; }
    let Lv=0;
    if(borderMask&&borderMask[i]) Lv=1;
    if(ornMask&&ornMask[i]) Lv=2;
    if(textMask[i]) Lv=3;
    level[i]=Lv;
  }
  const th=P.thickness;
  const zTop=[th, clampRelief(th,P.borderMode,P.borderHeight), clampRelief(th,P.ornamentMode,P.ornamentHeight), clampRelief(th,P.textMode,P.textHeight)];
  const colOf=[hexToRGB(P.plateColor),hexToRGB(P.borderColor),hexToRGB(P.ornamentColor),hexToRGB(P.textColor)];

  const pos=[],col=[],boxesMM=[];
  const levelPos=[[],[],[],[]]; // per-level position-only lists, for the 3MF exporter's one-object-per-color
  let vol=0;
  for(let Lv=0;Lv<4;Lv++){
    const sub=new Uint8Array(N); let any=false;
    for(let i=0;i<N;i++) if(level[i]===Lv){ sub[i]=1; any=true; }
    if(!any) continue;
    const rects=greedyRects(sub,Wpx,Hpx), zt=zTop[Lv], c=colOf[Lv], lp=levelPos[Lv];
    for(const r of rects){
      const x0=r.x0/res-P.plateW/2, x1=r.x1/res-P.plateW/2;
      const y1=P.plateH/2-r.y0/res, y0=P.plateH/2-r.y1/res;
      const V=boxVerts(x0,x1,y0,y1,0,zt);
      for(let i=0;i<V.length;i+=3){ pos.push(V[i],V[i+1],V[i+2]); col.push(c[0],c[1],c[2]); lp.push(V[i],V[i+1],V[i+2]); }
      boxesMM.push({x0,x1,y0,y1,level:Lv});
      vol+=(x1-x0)*(y1-y0)*zt;
    }
  }
  return {
    pos:new Float32Array(pos), color:new Float32Array(col), boxesMM,
    levelPos:levelPos.map(a=>new Float32Array(a)),
    triCount:pos.length/9, volMM3:vol, minFontMM, res
  };
}

