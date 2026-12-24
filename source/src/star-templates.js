/* Templates contain local star geometry only. Keep the active drawing preset
   in the project session and the user's library in origin-local storage. */
function fitStarTemplate(shape,radius){
  const a=clone(shape),scale=radius/a.outer;
  a.clip=Math.min(radius,a.clip*scale);a.inner=Math.min(a.clip,a.inner*scale);a.outer=radius;return a;
}
function drawingStar(radius){
  const preset=SHAPER.enabled.star?SHAPER.template:SHAPER.star;
  return preset?fitStarTemplate(preset,radius):C.starDefaults(radius);
}
function starPresets(){
  const list=[];
  function make(name,points,inner,clip=1,spread=0,tip=0,side=0,gap=0){
    const a=C.starDefaults(100);
    Object.assign(a,{points,inner:100*inner,clip:100*clip,gap});
    a.corners.left.turn=-spread;a.corners.right.turn=spread;
    a.curves.tip.bend=tip;a.curves.left.bend=a.curves.right.bend=side;
    list.push({name,shape:a});return a;
  }
  make('Classic Star',5,.47);
  make('Sparkle',4,.26,1,0,0,.14);
  make('Sun',16,.72);
  make('Gear',10,.68,.94,.096,0,0,.29);
  make('Flower',7,.39,.8,.25,-.68,-.125);
  for(const n of [3,4]){
    const a=make(n===3?'Clover':'Lucky Clover',n,.41,.96,n===3 ? .41 : .32,-.3,-.17);
    C.addStarTip(a);a.tipNodes[0].y=n===3 ? .206 : .18;
  }
  make('Saw Blade',14,.74).outerAngle+=.187;
  make('Shuriken',4,.35,1,0,0,.12).outerAngle+=.52;
  make('Pinwheel',6,.22,.93,.12,-.14,.095).outerAngle+=.38;
  make('Badge',20,.85,.98,.035,-.45);
  make('Spider Web',8,.55,1,0,0,.09);
  make('Explosion',11,.45).outerAngle+=.17;
  const snow=make('Snowflake',6,.24,.84,.13,0,0,.27);
  C.addStarTip(snow);snow.tipNodes[0].y=-.16;
  for(let i=0;i<2;i++){C.addStarTip(snow);snow.tipNodes.at(-1).y=.14;}
  const crown=make('Crown',5,.56,.87,.19);
  C.addStarTip(crown);crown.tipNodes[0].y=-.16;
  const splash=make('Splash',9,.48,.95,.05,-.65,.18);
  splash.corners.left.depth=.16;
  return list;
}
function mutateStar(shape){
  const a=clone(shape),jitter=m=>(Math.random()*2-1)*m;
  a.points=clamp(a.points+Math.round(jitter(2)),3,64);
  a.inner=clamp(a.inner+jitter(14),8,91);
  a.clip=clamp(a.clip+jitter(9),a.inner+2,100);
  a.outerAngle+=jitter(1.3)/a.points;
  a.gap=clamp(a.gap+jitter(.09),0,.45);
  for(const c of Object.values(a.curves))c.bend=clamp(c.bend+jitter(.16),-1.5,1.5);
  return a;
}
function templateImage(canvas,shape){
  const c=C.starContour(shape),b=localBounds({kind:'path',contours:[c]});
  const ctx=canvas.getContext('2d'),size=canvas.width;
  ctx.clearRect(0,0,size,size);ctx.save();
  const scale=size*.84/Math.max(.001,b.x1-b.x0,b.y1-b.y0);
  ctx.translate(size/2,size/2);ctx.scale(scale,scale);
  ctx.translate(-(b.x0+b.x1)/2,-(b.y0+b.y1)/2);
  ctx.beginPath();C.tracePath(ctx,[c]);ctx.fillStyle='#cec5ff';ctx.fill('evenodd');
  ctx.lineWidth=size*.018/scale;ctx.lineJoin='round';ctx.strokeStyle='#282043';ctx.stroke();ctx.restore();
}
function readStarItem(item){
  const a=item.shape;
  if(typeof item.name!=='string'||!item.name.trim()||!Number.isInteger(a.points)||a.points<3||a.points>64||
    a.outer!==100||a.inner<=0||a.inner>a.clip||a.clip>100||a.gap<0||a.gap>.45)throw Error('Invalid template');
  const valid=(o,keys)=>keys.every(k=>Number.isFinite(o[k])&&Math.abs(o[k])<1e6);
  if(!valid(a,['inner','clip','outerAngle','innerAngle','gap']))throw Error('Invalid geometry');
  const shape=C.starDefaults(100);
  for(const k of ['points','inner','clip','gap','outerAngle','innerAngle'])shape[k]=a[k];
  for(const group of ['corners','curves'])for(const [k,obj] of Object.entries(shape[group])){
    const input=a[group][k];if(!valid(input,Object.keys(obj)))throw Error('Invalid curve');
    for(const key of Object.keys(obj))obj[key]=input[key];
  }
  if(a.tipNodes){
    if(!Array.isArray(a.tipNodes)||a.tipNodes.length>512)throw Error('Invalid nodes');
    for(const n of a.tipNodes){
      C.addStarTip(shape);const p=shape.tipNodes.at(-1);
      if(!valid(n,['x','y'])||n.u!==p.u)throw Error('Invalid node');
      p.x=n.x;p.y=n.y;
    }
  }
  return {name:item.name.trim().slice(0,64),shape};
}
function starGallery(source,apply,anchor){
  const storage='oskyn.starTemplates.v1',built=starPresets();
  let mine=[],items=built,selected=fitStarTemplate(source,100),index=-1;
  const box=document.createElement('dialog');box.id='starGallery';
  box.setAttribute('aria-label','Star templates');
  box.innerHTML=`<style>
  #starGallery{position:fixed;box-sizing:border-box;width:min(410px,96vw);height:min(665px,96dvh);max-width:96vw;max-height:96vh;margin:auto;padding:12px;border:1px solid var(--line);border-radius:14px;color:var(--fg);background:var(--panel);box-shadow:0 12px 45px #0004}
  #starGallery[open]{display:flex;flex-direction:column;gap:8px}
  #starGallery::backdrop{background:#12122555}
  #starGallery .sgRow{display:flex;gap:5px;align-items:center}
  #starGallery button{min-height:40px;padding:4px 7px;flex:1;background:var(--panel2);color:var(--fg);border:1px solid var(--line);border-radius:7px;touch-action:manipulation}
  #starGallery button[aria-pressed=true],#starGallery .sgApply{background:var(--accent);color:var(--accentFg,white)}
  #starGallery .sgGrid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));align-content:start;flex:1;min-height:0;gap:5px;overflow:auto;touch-action:pan-y;overscroll-behavior:contain}
  #starGallery .sgGrid button{min-width:0;background:#faf9ff;padding:3px;aspect-ratio:1;touch-action:pan-y}
  #starGallery .sgGrid button[aria-pressed=true]{box-shadow:inset 0 0 0 3px var(--accent);background:#ece8ff}
  #starGallery canvas{display:block;width:100%;height:auto;pointer-events:none}
  #starGallery .sgPreview{width:62px;border-radius:8px;background:white}
  #starGallery .sgRow span{flex:1;overflow-wrap:anywhere;max-height:56px;overflow:auto}
  #starGallery [hidden]{display:none!important}
  @media(max-height:460px){#starGallery[open]{width:min(720px,96vw);display:grid;grid-template-columns:42% 1fr;grid-template-rows:auto 1fr auto auto}#starGallery .sgGrid{grid-column:2;grid-row:1/5}#starGallery .sgRow{min-height:0}#starGallery .sgPreview{width:54px}}
  </style>
  <div class="sgRow"><button>Built-in</button><button>My templates</button><button style="flex:0 0 42px" aria-label="Close">×</button></div>
  <div class="sgRow"><canvas class="sgPreview" width="240" height="240"></canvas><span></span></div>
  <div class="sgGrid"></div>
  <div class="sgRow sgActions"></div>
  <div class="sgRow"><button>+ Save current</button><button>Mutate</button><button class="sgApply">Apply</button></div>`;
  document.body.append(box);
  const [library,personal,close,save,mutate,use]=box.querySelectorAll('button');
  const grid=box.querySelector('.sgGrid'),actions=box.querySelector('.sgActions'),message=box.querySelector('span');
  let writable=true;
  try{mine=JSON.parse(localStorage.getItem(storage)||'[]').map(readStarItem);}catch{writable=false;}
  function store(next){
    try{
      if(!writable)throw Error();
      localStorage.setItem(storage,JSON.stringify(next));mine=next;return true;
    }catch{message.textContent='Cannot save in this browser.';return false;}
  }
  function show(next,choice=-1){
    items=next;index=choice;
    library.setAttribute('aria-pressed',items===built);personal.setAttribute('aria-pressed',items===mine);
    grid.replaceChildren();grid.scrollTop=0;actions.replaceChildren();actions.hidden=items!==mine;
    grid.style.gridTemplateColumns=items!==mine&&items!==built?'repeat(3,minmax(0,1fr))':'';
    if(!items.length){const empty=document.createElement('span');empty.style.gridColumn='1/-1';empty.textContent='No saved templates yet.';grid.append(empty);}
    items.forEach((item,i)=>{
      const b=document.createElement('button'),c=document.createElement('canvas');
      b.title=item.name;b.setAttribute('aria-label',item.name);c.width=c.height=160;
      templateImage(c,item.shape);b.append(c);grid.append(b);b.onclick=()=>choose(i);
    });
    function choose(i){
      index=i;if(i>=0)selected=items[i].shape;
      templateImage(box.querySelector('.sgPreview'),selected);
      message.textContent=i>=0?items[i].name:items===mine?'Select a saved shape':items===built?'Current shape':'Choose a variation';
      [...grid.children].forEach((b,j)=>b.setAttribute('aria-pressed',j===i));
      use.disabled=i<0;
      for(const b of actions.children)b.disabled=i<0&&b.textContent!=='Import';
    }
    function action(text,fn){
      const b=document.createElement('button');b.textContent=text;b.onclick=fn;actions.append(b);
    }
    if(items===mine){
      action('Rename',()=>{
        const name=prompt('Template name',mine[index].name)?.trim().slice(0,64);
        if(name&&store(mine.map((v,i)=>i===index?{...v,name}:v)))show(mine,index);
      });
      action('Delete',()=>{
        if(confirm('Delete “'+mine[index].name+'”?')&&store(mine.filter((_,i)=>i!==index)))show(mine);
      });
      action('Export',()=>{
        const a=document.createElement('a');a.download=mine[index].name+'.star.json';
        a.href=URL.createObjectURL(new Blob([JSON.stringify(mine[index])],{type:'application/json'}));
        a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
      });
      action('Import',()=>{
        const file=document.createElement('input');file.type='file';file.accept='.json,application/json';
        file.onchange=async()=>{
          try{
            const f=file.files[0];if(!f)return;if(f.size>1000000)throw Error();
            const item=readStarItem(JSON.parse(await f.text()));
            if(store([...mine,item]))show(mine,mine.length-1);
          }catch{message.textContent='Invalid star template.';}
        };file.click();
      });
    }
    choose(choice);if(choice>=0)grid.children[choice].scrollIntoView({block:'nearest'});
  }
  library.onclick=()=>show(built);personal.onclick=()=>show(mine);
  close.onclick=()=>box.close();
  save.onclick=()=>{
    const name=prompt('Template name','Star '+(mine.length+1))?.trim().slice(0,64);
    if(name&&store([...mine,{name,shape:clone(selected)}]))show(mine,mine.length-1);
  };
  mutate.onclick=()=>show(Array.from({length:9},(_,i)=>({name:'Variation '+(i+1),shape:mutateStar(selected)})));
  use.onclick=()=>{apply(fitStarTemplate(selected,source.outer));box.close();};
  box.onkeydown=e=>e.stopPropagation();box.onclose=()=>box.remove();
  box.showModal();show(built);
  if(anchor&&innerWidth>850&&innerHeight>500){
    const r=anchor.getBoundingClientRect(),w=box.offsetWidth;
    box.style.margin='0';box.style.inset='auto';
    box.style.left=clamp(r.right+w+12<innerWidth?r.right+8:r.left-w-8,6,innerWidth-w-6)+'px';
    box.style.top=clamp(r.top-75,6,innerHeight-box.offsetHeight-6)+'px';
  }
  return box;
}
function starTemplateHold(button){
  let timer=0,origin;
  const cancel=()=>{clearTimeout(timer);origin=null;};
  button.style.webkitTouchCallout='none';
  button.title+=' · Hold for templates';
  button.oncontextmenu=e=>e.preventDefault();
  button.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0)return;
    origin=e;
    timer=setTimeout(()=>{
      cancel();
      if(REC.armed||S.playing)return;
      starGallery(drawingStar(100),shape=>{
        SHAPER.template=shape;SHAPER.enabled.star=true;
        S.sel=[];S.nodeSel=null;button.click();invalidate();
      });
    },460);
  });
  button.addEventListener('pointermove',e=>{
    if(origin&&Math.hypot(e.clientX-origin.clientX,e.clientY-origin.clientY)>9)cancel();
  });
  for(const name of ['pointerleave','pointerup','pointercancel','lostpointercapture'])button.addEventListener(name,cancel);
}
function starTemplateButton(box,input){
  const button=document.createElement('button');button.id='starTemplates';button.textContent='▦';
  button.title='Templates';button.setAttribute('aria-label','Templates');
  button.style.cssText='width:29px;height:29px;padding:0;vertical-align:middle;font-size:18px';
  input.style.width='54px';box.style.width='94px';input.after(button);
  button.onclick=()=>{
    const one=starSelection();if(!one||REC.armed)return;
    starGallery(one.o.star,shape=>{
      pushUndo();C.ensureEditable(getLayer(one.lid),S.frame);
      const o=findEditable(one.lid,one.id);o.star=shape;shapePut(o,C.starContour(shape));commit();
    },box);
  };
}
