/* This adapter is injected inside the shared editor scope by mobile/build.cjs.
   The desktop build and the common animation core are not modified. */
document.body.classList.add('oskyn-mobile');
document.title='oskyn '+APP_VERSION+' · Mobile preview';
const mobile={panel:null,panels:{},transform:false,columns:3,navOwner:null,blocked:new Set(),recorded:new Set(),recordUntil:0};
const mobileMods=Object.fromEntries(['Shift','Control','Alt'].map(key=>[key,{latched:false,held:new Map()}]));
const mobileKey=key=>mobileMods[key].latched||mobileMods[key].held.size>0;
const mobileFrozenEvents=new WeakSet();
function mobileEvent(e,extra={}){
  if(mobileFrozenEvents.has(e)&&!Object.keys(extra).length)return e;
  return new Proxy(e,{get(target,key){if(Object.hasOwn(extra,key))return extra[key];if(key==='shiftKey')return target.shiftKey||mobileKey('Shift');if(key==='ctrlKey')return target.ctrlKey||mobileKey('Control');if(key==='altKey')return target.altKey||mobileKey('Alt');const value=Reflect.get(target,key,target);return typeof value==='function'?value.bind(target):value;}});
}
const mobileTop=document.createElement('div');mobileTop.id='mobileTop';
for(const id of ['mFile','mExport'])mobileTop.appendChild($('#'+id));
function mobileButton(id,text,fn,parent){const b=document.createElement('button');b.type='button';b.id=id;b.textContent=text;b.addEventListener('click',fn);parent.appendChild(b);return b;}
mobileButton('mobileEdit','Edit',()=>mobileEditMenu(),mobileTop);
mobileButton('mobileFit','Fit',()=>fitView(),mobileTop);
mobileButton('mobilePreview','Preview',()=>openPreview(),mobileTop);
mobileButton('mobileDelete','Delete',()=>{
  if(mobileTouch.points.size){mobileCancelSingle();mobileTouch.mode='blocked';return;}
  if(REC.armed)recordSetArmed(false);
  if(mobile.panel==='timeline')frameAction('rmframe');
  else if(S.tool==='node'&&kNodeKeys().length)deleteNode();
  else deleteSel();
},mobileTop);
mobileButton('mobileMore','More',()=>{
  mobileCommands.hidden=!mobileCommands.hidden;$('#mobileMore').setAttribute('aria-expanded',String(!mobileCommands.hidden));
  for(const p of Object.values(mobile.panels))if(!p.box.hidden)mobilePlacePanel(p,true);
},mobileTop);
const mobileCommands=document.createElement('nav');mobileCommands.id='mobileCommands';mobileCommands.hidden=true;mobileCommands.setAttribute('aria-label','Editor commands');
const mobileCommandRow=document.createElement('div');mobileCommandRow.className='mobile-command-row';mobileCommands.appendChild(mobileCommandRow);$('#stagewrap').appendChild(mobileCommands);
for(const id of ['mPath','kSelectBar','kNodeBar','gridControls','zOut','zVal','zIn','bHelp','bTheme','kThemePalette'])mobileCommandRow.appendChild($('#'+id));
for(const [id,path] of Object.entries({mobilePreview:'M6 4L19 12L6 20Z',mobileDelete:'M4 6H20M9 6V3H15V6M6 6L7 21H17L18 6M10 10V17M14 10V17',mobileMore:'M4 12H5M11 12H12M18 12H19'})){
  const b=mobileTop.querySelector('#'+id);b.setAttribute('aria-label',b.textContent);b.title=b.textContent;
  b.innerHTML='<span>'+b.textContent+'</span><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"><path d="'+path+'" stroke="currentColor" fill="none" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"/></svg>';
}
$('#stagewrap').appendChild(mobileTop);
$('#mobileMore').setAttribute('aria-expanded','false');$('#mobileMore').setAttribute('aria-controls','mobileCommands');
const mobileQuick=document.createElement('div');mobileQuick.id='mobileQuick';mobileQuick.setAttribute('aria-label','Undo and redo');for(const id of ['bUndo','bRedo'])mobileQuick.appendChild($('#'+id));$('#stagewrap').appendChild(mobileQuick);
const mobileReminders=document.createElement('div');mobileReminders.id='mobileReminders';mobileReminders.setAttribute('aria-label','Active modifiers and recording status');$('#stagewrap').appendChild(mobileReminders);
for(const key of Object.keys(mobileMods)){const s=document.createElement('span');s.id='mobileReminder'+key;s.className='mobile-reminder';s.textContent=key==='Control'?'Ctrl':key;s.hidden=true;mobileReminders.appendChild(s);}
const mobileRecordStatus=document.createElement('span');mobileRecordStatus.id='mobileRecordStatus';mobileRecordStatus.hidden=true;mobileReminders.appendChild(mobileRecordStatus);
const mobileRecordCount=document.createElement('span');mobileRecordCount.id='mobileRecordCount';mobileRecordCount.setAttribute('aria-live','off');mobileRecordCount.hidden=true;mobileReminders.appendChild(mobileRecordCount);

function mobilePanel(id,label,content,width,side){
  const box=document.createElement('section');box.id='mobilePanel-'+id;box.className='mobile-panel';box.hidden=true;box.setAttribute('aria-label',label+' panel');
  const head=document.createElement('div');head.className='mobile-panel-head';head.innerHTML='<strong>'+label+'</strong>';
  const reset=document.createElement('button');reset.type='button';reset.textContent='↑';reset.setAttribute('aria-label','Scroll '+label+' to start');head.appendChild(reset);
  const close=document.createElement('button');close.type='button';close.textContent='×';close.setAttribute('aria-label','Close '+label+' panel');close.addEventListener('click',()=>mobileClosePanel());head.appendChild(close);box.appendChild(head);
  const body=document.createElement('div');body.className='mobile-panel-body';const viewport=document.createElement('div');viewport.className='mobile-panel-viewport';const inner=document.createElement('div');inner.className='mobile-panel-content';inner.appendChild(content);viewport.appendChild(inner);body.appendChild(viewport);
  box.appendChild(body);$('#stagewrap').appendChild(box);
  const state={id,box,head,viewport,inner,width,side,z:1,x:0,y:0,left:null,top:null};mobile.panels[id]=state;
  reset.addEventListener('click',()=>{viewport.scrollTo(0,0);if(id==='timeline'){$('#tlScroll').scrollTo(0,0);content.querySelector('.tl-bar').scrollTo(0,0);}});
  if(id==='timeline'){
    const expand=document.createElement('button');
    expand.type='button';const icon=full=>'<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" style="vertical-align:middle"><path fill="none" stroke="currentColor" stroke-width="2" d="'+(full?'M3 9H9V3M15 3V9H21M3 15H9V21M15 21V15H21':'M3 9V3H9M15 3H21V9M3 15V21H9M15 21H21V15')+'"/></svg>';
    expand.innerHTML=icon(false);expand.setAttribute('aria-label','Full screen timeline');
    expand.setAttribute('aria-pressed','false');
    expand.onclick=()=>{
      const full=box.classList.toggle('expanded');
      expand.setAttribute('aria-pressed',String(full));expand.innerHTML=icon(full);
      mobilePlacePanel(state);syncKeyArrows();
    };
    head.insertBefore(expand,reset);
  }else mobilePanelGesture(state,head);
  return state;
}
function mobileApplyPanel(p){
  p.inner.style.transform='none';
}
function mobileSafe(){const style=getComputedStyle(document.documentElement);return Object.fromEntries(['top','bottom','left','right'].map(k=>[k,parseFloat(style.getPropertyValue('--mobile-safe-'+k))||0]));}
function mobilePlacePanel(p,reset=false){
  const safe=mobileSafe(),W=stageW,H=stageH,safeTop=(mobileCommands.hidden?58:106)+safe.top,safeBottom=76+safe.bottom;
  const timeline=p.id==='timeline',full=timeline&&p.box.classList.contains('expanded');
  const top=full?safe.top:safeTop,bottom=full?safe.bottom:safeBottom;
  const available=W-safe.left-safe.right;
  p.box.style.width=(timeline?available-(full?0:12):Math.min(p.width,available-24))+'px';
  p.box.style.height=Math.max(110,H-top-bottom)+'px';
  if(timeline){
    p.box.style.left=safe.left+(available-p.box.offsetWidth)/2+'px';
    p.box.style.top=top+'px';
    return;
  }
  if(reset||p.left===null){
    p.left=p.side==='right'?W-safe.right-p.box.offsetWidth-12:safe.left+(available-p.box.offsetWidth)/2;
    p.top=safeTop;
  }
  p.left=clamp(p.left,4+safe.left,Math.max(4+safe.left,W-safe.right-p.box.offsetWidth-4));p.top=clamp(p.top,4+safe.top,Math.max(4+safe.top,H-safe.bottom-p.box.offsetHeight-4));p.box.style.left=p.left+'px';p.box.style.top=p.top+'px';
  mobileApplyPanel(p);
}
function mobileClosePanel(){finishKeyHold();keyFocus=null;keyArrows.hidden=true;for(const p of Object.values(mobile.panels))p.box.hidden=true;mobile.panel=null;for(const b of document.querySelectorAll('[data-mobile-panel]'))b.setAttribute('aria-expanded','false');}
function mobileOpenPanel(id){
  if(mobile.panel===id){mobileClosePanel();return;}
  mobileClosePanel();toggleProjectMenu(false);const p=mobile.panels[id];p.box.hidden=false;mobile.panel=id;mobilePlacePanel(p,id==='tools');const b=document.querySelector('[data-mobile-panel="'+id+'"]');if(b)b.setAttribute('aria-expanded','true');
}
/* Gesture ownership belongs to the heading where both touches started.
   It is not transferred to a field when one finger is lifted or moves out. */
function mobilePanelGesture(p,area){
  const points=new Map();let mode=null,start=null;
  area.addEventListener('pointerdown',e=>{
    if(e.target.closest('button'))return;
    if(mobile.navOwner&&mobile.navOwner!==area)return;e.preventDefault();e.stopPropagation();area.setPointerCapture(e.pointerId);mobile.navOwner=area;points.set(e.pointerId,e);
    if(e.pointerType==='mouse'){mode='mouse';start={cx:e.clientX,cy:e.clientY,left:p.left,top:p.top};}
    if(points.size===2){const [a,b]=[...points.values()];mode='gesture';start={cx:(a.clientX+b.clientX)/2,cy:(a.clientY+b.clientY)/2,d:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)||1,z:p.z,x:p.x,y:p.y,left:p.left,top:p.top};}
  });
  area.addEventListener('pointermove',e=>{
    if(!points.has(e.pointerId))return;e.preventDefault();e.stopPropagation();points.set(e.pointerId,e);if(mode==='mouse'){p.left=start.left+e.clientX-start.cx;p.top=start.top+e.clientY-start.cy;mobilePlacePanel(p);return;}if(mode!=='gesture'||points.size!==2)return;
    const [a,b]=[...points.values()],cx=(a.clientX+b.clientX)/2,cy=(a.clientY+b.clientY)/2;
    p.left=start.left+cx-start.cx;p.top=start.top+cy-start.cy;mobilePlacePanel(p);
  });
  const end=e=>{if(!points.has(e.pointerId))return;e.preventDefault();e.stopPropagation();points.delete(e.pointerId);mode='blocked';if(!points.size){mobile.navOwner=null;mode=null;start=null;}};
  for(const event of ['pointerup','pointercancel','lostpointercapture'])area.addEventListener(event,end);
  window.addEventListener('blur',()=>{points.clear();mode=null;start=null;if(mobile.navOwner===area)mobile.navOwner=null;});
}
const tools=$('#tools'),props=$('#props'),timeline=$('#tl');
const toolPanel=mobilePanel('tools','Tools',tools,260,'center');mobilePanel('props','Properties',props,302,'right');mobilePanel('timeline','Timeline',timeline,780,'bottom');
props.prepend($('#toolopts'));
const mobileRecordButton=$('#pRecord');
const timelineBar=timeline.querySelector('.tl-bar'),playRow=document.createElement('div'),frameRow=document.createElement('div');playRow.className=frameRow.className='mobile-timeline-row';
for(const id of ['pPlay','pPrev','pNext','pLoop','pOnion','pOnionOpt','pRecordAudio','pFirst','pLast','tcode'])playRow.appendChild($('#'+id));
for(const b of [...timelineBar.querySelectorAll('[data-fr]')])frameRow.appendChild(b);
const duplicateHistory=[$('#pUndo'),$('#pRedo')];timelineBar.replaceChildren(playRow,frameRow,...duplicateHistory);
const modifierGroup=document.createElement('div');modifierGroup.id='mobileModifiers';tools.appendChild(modifierGroup);
// Fixed shortcuts and the Tools panel share a single modifier state.
const modRail=document.createElement('div');
modRail.id='mobileModRail';modRail.setAttribute('role','group');modRail.setAttribute('aria-label','Sticky modifiers');
for(const [key,glyph,label] of [['Shift','⇧','Shift'],['Control','⌃','Ctrl'],['Alt','⌥','Alt']]){
  const b=document.createElement('button');
  b.type='button';b.id='rail'+key;b.setAttribute('aria-label',label);
  b.innerHTML='<span aria-hidden="true">'+glyph+'</span>'+label;
  b.addEventListener('click',()=>{
    mobileMods[key].latched=!mobileMods[key].latched;
    mobileSyncModifiers();
  });
  modRail.appendChild(b);
}
// Account for command bar height and wrapping status badges.
const contextLayout=new ResizeObserver(()=>{
  const style=$('#stagewrap').style;
  style.setProperty('--commands-height',mobileCommands.offsetHeight+'px');
  style.setProperty('--status-height',mobileReminders.offsetHeight+'px');
});
contextLayout.observe(mobileCommands);
contextLayout.observe(mobileReminders);
$('#stagewrap').appendChild(modRail);
function mobileSyncModifiers(){
  for(const key of Object.keys(mobileMods)){const on=mobileKey(key),b=$('#mobileMod'+key);if(b)b.setAttribute('aria-pressed',String(on));$('#rail'+key).setAttribute('aria-pressed',String(on));$('#mobileReminder'+key).hidden=!on;}
  document.body.classList.toggle('mobile-modifiers-visible',Object.keys(mobileMods).some(mobileKey));
  S.shiftHeld=mobileKey('Shift');skeletonHudModifiers(mobileKey('Control'),mobileKey('Shift'));invalidate();
}
for(const key of Object.keys(mobileMods)){
  const b=document.createElement('button');b.type='button';b.id='mobileMod'+key;b.dataset.mobileMod=key;b.textContent=key;b.setAttribute('aria-pressed','false');modifierGroup.appendChild(b);
  b.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();b.setPointerCapture(e.pointerId);mobileMods[key].held.set(e.pointerId,{time:performance.now(),used:false});mobileSyncModifiers();});
  b.addEventListener('pointerup',e=>{const h=mobileMods[key].held.get(e.pointerId);if(!h)return;e.preventDefault();mobileMods[key].held.delete(e.pointerId);if(!h.used&&performance.now()-h.time<350)mobileMods[key].latched=!mobileMods[key].latched;mobileSyncModifiers();});
  for(const event of ['pointercancel','lostpointercapture'])b.addEventListener(event,e=>{if(mobileMods[key].held.delete(e.pointerId))mobileSyncModifiers();});
  b.addEventListener('click',e=>{if(e.detail!==0)return;mobileMods[key].latched=!mobileMods[key].latched;mobileSyncModifiers();});
}
modifierGroup.appendChild(mobileRecordButton);
for(const p of Object.values(mobile.panels))new MutationObserver(()=>{if(!p.box.hidden)mobileApplyPanel(p);}).observe(p.inner,{childList:true,subtree:true});
const layoutButton=$('#kToolLayout');
layoutButton.remove();
const toolNames={select:'Select',node:'Nodes',bucket:'Fill',dropper:'Pick color',star:'Star / Cog',deform:'Deform'};
for(const b of tools.querySelectorAll('.tool')){
  const name=document.createElement('span');
  name.textContent=toolNames[b.dataset.tool]||b.getAttribute('aria-label').split(' (')[0];
  b.appendChild(name);
}
const columns=document.createElement('button');
columns.type='button';
toolPanel.head.insertBefore(columns,toolPanel.head.querySelector('button'));
function syncColumns(){
  columns.textContent=mobile.columns+' cols';
  columns.setAttribute('aria-label','Tool columns: '+mobile.columns+'. Tap to change');
  tools.style.setProperty('--cols',mobile.columns);
}
columns.onclick=()=>{mobile.columns=mobile.columns%3+1;syncColumns();};
syncColumns();
// A drag starting on a tool is a scroll, even when the browser synthesizes a click.
let toolSwipe=null;
tools.addEventListener('pointerdown',e=>{
  toolSwipe=null;
  if(e.pointerType!=='touch'||!e.target.closest('.tool'))return;
  toolSwipe={id:e.pointerId,x:e.clientX,y:e.clientY};
  if(!e.target.closest('[data-tool=star]'))e.stopPropagation();
},true);
tools.addEventListener('pointermove',e=>{
  if(toolSwipe?.id===e.pointerId&&Math.hypot(toolSwipe.x-e.clientX,toolSwipe.y-e.clientY)>9)toolSwipe.moved=true;
},true);
tools.addEventListener('pointercancel',()=>{if(toolSwipe)toolSwipe.moved=true;},true);
tools.addEventListener('click',e=>{
  if(e.detail&&toolSwipe?.moved&&e.target.closest('.tool')){e.preventDefault();e.stopImmediatePropagation();}
  toolSwipe=null;
},true);
tools.addEventListener('click',e=>{
  if(e.target.closest('.tool')&&!Object.values(mobileMods).some(m=>m.held.size))mobileClosePanel();
});

for(const [id,label,icon] of [['tools','Tools','✎'],['props','Properties','☷'],['timeline','Timeline','Timeline']]){
  const b=mobileButton('mobile'+id[0].toUpperCase()+id.slice(1)+'Toggle',icon,()=>mobileOpenPanel(id),$('#stagewrap'));b.className='mobile-edge';b.dataset.mobilePanel=id;b.setAttribute('aria-label','Open '+label+' panel');b.setAttribute('aria-expanded','false');
  let down=null;b.addEventListener('pointerdown',e=>{if(e.button===0){down={x:e.clientX,y:e.clientY};b.setPointerCapture(e.pointerId);}});
  b.addEventListener('pointerup',e=>{if(!down)return;const dx=e.clientX-down.x,dy=e.clientY-down.y;down=null;if(Math.hypot(dx,dy)>12){mobileLastClick={button:b,time:performance.now()};mobileOpenPanel(id);}});
}

helpPanel=target=>{
  mobileClosePanel();
  if(mobileCommands.contains(target)){
    if(mobileCommands.hidden)$('#mobileMore').click();
    return;
  }
  for(const [id,panel] of Object.entries(mobile.panels))if(panel.box.contains(target)){mobileOpenPanel(id);return;}
};
function mobileTouchHelp(){openModal('Mobile preview','<p>Use the edge handles for Tools, Properties and Timeline. One panel opens at a time. Swipe inside a panel to scroll. The timeline toolbar and frames scroll independently left and right. Two fingers on the panel heading move the whole panel. ↑ scrolls to the start. Preview and Delete stay visible at the top.</p><p>Select one drawing and drag a round arrow to rotate it. Edit → Show transform handles adds resizing and pivot controls. Shift also reveals handles and keeps proportions when dragging a corner. Add Control to resize around the pivot. Shift snaps rotation to 15°. Two fingers on the canvas pan and zoom the drawing. A second finger cancels an unfinished single-finger edit. Hold a canvas object or a frame for its menu.</p><p>Tap Shift, Control or Alt to latch it, or hold it while drawing. The faint canvas reminders ignore touches. REC arms drag-to-record: drag an object, node or bone, then release to stop. Undo/Redo stay visible.</p><p>Save projects explicitly. Photo import and saving to Files must still be verified on a real iPhone. PWA/offline installation is not included in this preview.</p>');}
function mobileEditMenu(pos){
  const one=singleSel(),nodeItems=S.tool==='node'&&nodeEditable(one?.o)&&!one.o.skin&&!one.o.skel?[
    ...['corner','straight','smooth','symmetric','auto'].map((op,i)=>({label:['Corner nodes','Straight segments','Smooth nodes','Symmetric nodes','Auto-smooth nodes'][i],fn:()=>kNodeOperation(op)})),
    {label:'Delete selected nodes',disabled:!kNodeKeys().length,fn:deleteNode},
    ...(pos&&kCurveHit(one.o,pos.x-stage.getBoundingClientRect().left,pos.y-stage.getBoundingClientRect().top)?[{label:'Add node here',fn:()=>nodeDbl(stagePt({clientX:pos.x,clientY:pos.y}))}]:[]),'-'
  ]:[];
  showMenu(pos?null:$('#mobileEdit'),[
    ...nodeItems,
    ...(one?.o.kind==='clip'?[{label:'Edit symbol',fn:()=>enterSym(one.o.sym)}]:[]),
    ...(one?.o.kind==='text'?[{label:'Edit text',fn:()=>startTextEdit(null,{lid:one.lid,id:one.id})}]:[]),
    {label:'∞ Edit across frames',disabled:!one,fn:()=>{mobileClosePanel();$('#across').click();}},
    ...(one?[{label:'⊕ Attachment Point',fn:()=>{mobileClosePanel();setTool('select');$('#attachPoint').click();}}]:[]),
    {label:'Copy objects',disabled:!S.sel.length,fn:copySel},{label:'Paste objects',disabled:!S.clipboard.length,fn:()=>pasteClip()},
    {label:'Duplicate',disabled:!S.sel.length,fn:duplicateSel},{label:'Delete selected',disabled:!S.sel.length,fn:deleteSel},
    {label:'Deselect',fn:()=>{S.sel=[];S.nodeSel=null;refreshProps();invalidate();}},
    {label:mobile.transform?'Hide resize and pivot':'Show transform handles',fn:()=>{mobile.transform=!mobile.transform;invalidate();}},
    {label:'Undo/Redo on '+(document.body.classList.contains('mobile-right-handed')?'left':'right'),fn:()=>document.body.classList.toggle('mobile-right-handed')},'-',
    {label:'Help & tutorials',fn:showHelp},{label:'Touch help',fn:mobileTouchHelp}
  ],pos);
}
function mobileResetPanels(){
  mobile.navOwner=null;mobile.blocked.clear();mobileClosePanel();mobileCommands.hidden=true;$('#mobileMore').setAttribute('aria-expanded','false');
  for(const p of Object.values(mobile.panels)){p.left=p.top=null;}
  mobileViewport();
}
/* Preserve the desktop menu semantics while allowing its built-in properties
   shortcuts to reveal the mobile sheet as well. */
$('#bProps').addEventListener('click',e=>{e.stopImmediatePropagation();mobileOpenPanel('props');},true);
$('#mFile').addEventListener('click',e=>{
  e.stopImmediatePropagation();showMenu(e.currentTarget,[
    {label:'New animation',fn:newOpenProject},{label:'Open project or .fla…',fn:pickFile},
    {label:'Import image…',fn:()=>$('#imgIn').click()},{label:'Save project',fn:saveProject},'-',
    {label:'Library & sounds…',fn:()=>{mobileOpenPanel('props');setTab('lib');}},
    {label:'Document settings…',fn:()=>{mobileOpenPanel('props');setTab('doc');}},
    {label:'Preview animation',fn:openPreview},{label:'Reset panel positions',fn:mobileResetPanels},{label:'Report a problem…',fn:showReport},{label:'Help & tutorials',fn:showHelp},{label:'Touch help',fn:mobileTouchHelp}
  ]);
},true);

// Touch drawing has no hovering cursor: constrain basic shapes and suppress
// the stale Pen rubber band after lifting a finger. Shared desktop code stays intact.
const mobileNativeBoxFrom=boxFrom;boxFrom=d=>mobileNativeBoxFrom(['rect','ellipse'].includes(d.type)?{...d,shift:true}:d);
const mobileNativePenPreview=drawPenPreview;drawPenPreview=ctx=>{
  const pen=S.pen;if(!pen)return;
  const hover=pen.hover;pen.hover=null;
  try{mobileNativePenPreview(ctx);}finally{pen.hover=hover;}
  if(pen.drag&&mobileTouch.penOffset?.closing){
    const [x,y]=w2s(pen.drag.x,pen.drag.y);
    ctx.save();ctx.beginPath();ctx.arc(x,y,11,0,Math.PI*2);
    ctx.strokeStyle='#fff';ctx.lineWidth=5;ctx.stroke();
    ctx.strokeStyle=CSSV.accent;ctx.lineWidth=3;ctx.stroke();ctx.restore();
  }
};

const nativeSetTab=setTab;setTab=(...args)=>{nativeSetTab(...args);if(mobile.panel==='props')requestAnimationFrame(()=>mobileApplyPanel(mobile.panels.props));};

selectionControlsHidden=()=>S.tool==='select'&&!mobile.transform&&!mobileKey('Shift')&&!S.shiftHeld;
const nativeHitHandle=hitHandle;hitHandle=(handles,x,y)=>{for(const h of handles){const p=w2s(h.x,h.y);if(Math.hypot(p[0]-x,p[1]-y)<=15)return h;}return nativeHitHandle(handles,x,y);};
const nativeNodeHit=hitNodePart;hitNodePart=(o,x,y)=>{let hit=null,distance=14;for(let ci=0;ci<o.contours.length;ci++)for(let ni=0;ni<o.contours[ci].nodes.length;ni++){const p=nodeScreen(o,o.contours[ci].nodes[ni],'anchor'),d=Math.hypot(p[0]-x,p[1]-y);if(d<distance){distance=d;hit={ci,ni,part:'anchor'};}}return hit||nativeNodeHit(o,x,y);};
const nativeSkeletonModifiers=skeletonHudModifiers;skeletonHudModifiers=(ctrl,shift)=>nativeSkeletonModifiers(ctrl||mobileKey('Control'),shift||mobileKey('Shift'));
const nativeFitView=fitView;fitView=()=>{
  if(!stageW||!stageH){nativeFitView();return;}
  const safe=mobileSafe(),b=S.edit.length?symBounds():{x0:0,y0:0,x1:S.doc.w,y1:S.doc.h},w=Math.max(20,b.x1-b.x0),h=Math.max(20,b.y1-b.y0),top=(mobileCommands.hidden?64:112)+safe.top,bottom=70+safe.bottom;
  S.view.z=clamp(Math.min((stageW-safe.left-safe.right-72)/w,Math.max(40,stageH-top-bottom)/h),.05,32);S.view.px=(stageW+safe.left-safe.right)/2-(b.x0+b.x1)/2*S.view.z;S.view.py=top+(stageH-top-bottom)/2-(b.y0+b.y1)/2*S.view.z;S.autoFit=true;updateZoom();invalidate();
};

/* REC reuses the shared take/overdub engine. A real drag supplies hold-Q in the
   mobile adapter; canvas navigation and panel controls never start a take. */
function mobileSyncRecord(){
  document.body.classList.toggle('mobile-record-visible',REC.armed);
  const b=$('#pRecord');b.textContent='REC';b.title=REC.armed?'Disarm drag-to-record':'Arm drag-to-record';
  mobileRecordStatus.hidden=!REC.armed;mobileRecordStatus.textContent=REC.running?'● REC':REC_AUDIO.waiting?'REC · loading audio':'● REC ready';mobileRecordStatus.className=REC.running?'running':'armed';
  mobileRecordCount.hidden=!mobile.recorded.size||(!REC.running&&performance.now()>mobile.recordUntil);mobileRecordCount.textContent='<'+mobile.recorded.size+' frames recorded>';
}
const nativeRecordSync=recordSync;recordSync=()=>{nativeRecordSync();mobileSyncRecord();};
const nativeRecordSetArmed=recordSetArmed;recordSetArmed=on=>{if(on&&!['select','node','bone','gradient'].includes(S.tool))setTool('select');nativeRecordSetArmed(on);mobileSyncRecord();};
const nativeRecordCapture=recordCapture;recordCapture=frame=>{nativeRecordCapture(frame);if(REC.running){mobile.recorded.add(frame);mobileSyncRecord();}};
const nativeRecordBegin=recordBegin;recordBegin=()=>{if(!REC.running&&REC.live&&REC.drag?.started)mobile.recorded.clear();nativeRecordBegin();mobileSyncRecord();};
const nativeRecordStop=recordStop;recordStop=()=>{const was=REC.running;nativeRecordStop();if(was){mobile.recordUntil=performance.now()+3000;setTimeout(mobileSyncRecord,3100);}mobileSyncRecord();};
const nativeToast=toast;toast=(msg,options)=>nativeToast(String(msg).startsWith('Record: choose a start frame')?'REC ready: drag an object, gradient, selected anchors or a bone. Release to stop.':msg,options);
const nodeLens=document.createElement('div');
nodeLens.id='mobileNodeLens';nodeLens.hidden=true;nodeLens.setAttribute('aria-hidden','true');
nodeLens.innerHTML='<canvas></canvas><span></span>';
$('#stagewrap').appendChild(nodeLens);
const lensCanvas=nodeLens.firstChild,lensCtx=lensCanvas.getContext('2d');
function startNodeLens(e){
  const d=S.drag;
  if(e.pointerType!=='touch'||d?.type!=='node')return;
  const o=findEval(d.lid,d.id),n=o?.contours[d.ci]?.nodes[d.ni];
  if(!n)return;
  const [x,y]=nodeScreen(o,n,d.part);
  d.lens={fine:e.ctrlKey&&!e.shiftKey,origin:s2w(x,y),finger:stagePt(e)};
  nodeLens.lastChild.textContent=d.lens.fine?'Ctrl · 5:1':'2.5×';
  invalidate();
}
function renderNodeLens(){
  const d=S.drag;
  if(!d?.lens||S.tool!=='node'){nodeLens.hidden=true;return;}
  const o=d.o||findEval(d.lid,d.id),n=o?.contours[d.ci]?.nodes[d.ni];
  if(!n){nodeLens.hidden=true;return;}
  const [x,y]=nodeScreen(o,n,d.part),{sx,sy}=d.lens.finger;
  const W=132,H=100,ratio=Math.min(3,dpr),w=Math.round(W*ratio),h=Math.round(H*ratio);
  if(lensCanvas.width!==w||lensCanvas.height!==h){lensCanvas.width=w;lensCanvas.height=h;}
  const sw=W*dpr/2.5,sh=H*dpr/2.5;
  lensCtx.clearRect(0,0,w,h);
  lensCtx.drawImage(stage,x*dpr-sw/2,y*dpr-sh/2,sw,sh,0,0,w,h);
  lensCtx.save();lensCtx.scale(ratio,ratio);lensCtx.translate(W/2,H/2);
  lensCtx.beginPath();
  for(let i=0;i<4;i++){lensCtx.moveTo(6,0);lensCtx.lineTo(22,0);lensCtx.rotate(Math.PI/2);}
  lensCtx.strokeStyle='#fff';lensCtx.lineWidth=3;lensCtx.stroke();
  lensCtx.strokeStyle='#191932';lensCtx.lineWidth=1;lensCtx.stroke();lensCtx.restore();
  let left=sx-W/2,top=sy-H-58;
  if(top<60){left=sx<stageW/2?sx+52:sx-W-52;top=sy-H/2;}
  nodeLens.style.left=stage.offsetLeft+clamp(left,5,stageW-W-5)+'px';
  nodeLens.style.top=stage.offsetTop+clamp(top,5,stageH-H-5)+'px';
  nodeLens.hidden=false;
}
const renderWithoutLens=renderStage;
renderStage=function(){renderWithoutLens();renderNodeLens();};
const dragWithoutLens=nodeDrag;
nodeDrag=function(w,e){
  const d=S.drag;
  if(d?.lens&&!d.nudge){
    const lens=d.lens;
    lens.finger=stagePt(e);
    const origin=d.part==='anchor'?d.start:lens.origin;
    const scale=lens.fine ? 0.2 : 1;
    w={x:origin.x+(w.x-d.start.x)*scale,y:origin.y+(w.y-d.start.y)*scale};
    invalidate();
  }
  dragWithoutLens(w,e);
};
const nativeOnDown=onDown,nativeOnMove=onMove,nativeOnUp=onUp;
onDown=e=>{
  if(S.tool==='bone')skeletonHoverAt(stagePt(e),false,true);
  const event=mobileEvent(e);
  if(S.tool==='node'&&event.pointerType==='touch'&&event.ctrlKey&&!event.shiftKey){
    const one=singleSel(),p=stagePt(event);
    if(one&&nodeEditable(one.o)&&!getLayer(one.lid).locked&&hitNodePart(one.o,p.sx,p.sy)){
      nativeOnDown(mobileEvent(e,{ctrlKey:false}));
      startNodeLens(event);return;
    }
  }
  // Only bypass Ctrl marquee on a visible transform handle. Drag moves
  // still receive Ctrl for pivot scaling and Shift for proportions/snap.
  if(S.tool==='select'&&event.ctrlKey&&event.button===0&&!S.space){
    const one=singleSel(),p=stagePt(event);
    if(one&&!one.o.skel&&!getLayer(one.lid).locked&&(
      mobileRotators(one).some(q=>Math.hypot(q.x-p.sx,q.y-p.sy)<=22)||
      hitHandle(getHandles(one.o),p.sx,p.sy))){
      return nativeOnDown(mobileEvent(e,{ctrlKey:false}));
    }
  }
  nativeOnDown(event);startNodeLens(event);
};
onMove=e=>{if(S.drag&&S.drag.type!=='pan'&&REC.armed&&S.frame<899)REC.held=true;nativeOnMove(mobileEvent(e));};
onUp=e=>{nodeLens.hidden=true;nativeOnUp(mobileEvent(e));REC.held=false;mobileSyncRecord();};

const mobileTouch={points:new Map(),mode:null,timer:0,hold:0,first:null,last:null,checkpoint:null,pinch:null,lastTap:null,doubleAt:0};
function mobileCheckpoint(){
  const entries=S.edit.map(({sym,frame,layerId,timelineLeft,timelineTop})=>({sym,frame,layerId,timelineLeft,timelineTop})),doc=snap();entries.forEach((e,i)=>Object.assign(S.edit[i],e));
  return {doc,entries,pen:S.pen?clone(S.pen):null,undo:H.stack.slice(),redo:H.redo.slice(),dirty:unsaved,serial:S.changeSerial||0,sel:clone(S.sel),nodeSel:clone(S.nodeSel),nodeKeys:clone(S.kNodeSelection||[]),multiNodeRefs:clone(S.multiNodeRefs||[]),view:{...S.view},autoFit:S.autoFit,recorded:[...mobile.recorded]};
}
function mobileCancelSingle(){
  nodeLens.hidden=true;
  clearTimeout(mobileTouch.timer);clearTimeout(mobileTouch.hold);
  if(REC.live||REC.running){REC.held=false;recordFinishDrag();REC.takeId=null;REC.targetId=null;REC.baseLayer=null;REC.doc=null;REC.lastFrame=null;REC.lastPose=null;}
  const saved=mobileTouch.checkpoint;S.draw=null;S.drag=null;C.freeBind.clear();
  if(saved){restoreSnap(saved.doc);S.pen=saved.pen;saved.entries.forEach((entry,i)=>{if(S.edit[i])Object.assign(S.edit[i],entry);});H.stack=saved.undo;H.redo=saved.redo;S.sel=saved.sel;S.nodeSel=saved.nodeSel;S.kNodeSelection=saved.nodeKeys;S.multiNodeRefs=saved.multiNodeRefs;S.view=saved.view;S.autoFit=saved.autoFit;unsaved=saved.dirty;S.changeSerial=saved.serial;mobile.recorded=new Set(saved.recorded);$('#mFile').classList.toggle('dirty',unsaved);notifyDesktopDirty();refreshAll();}
  REC.held=false;mobileTouch.checkpoint=null;mobileSyncRecord();
}
function mobileFreezeEvent(e){const frozen=mobileEvent(e,{shiftKey:e.shiftKey||mobileKey('Shift'),ctrlKey:e.ctrlKey||mobileKey('Control'),altKey:e.altKey||mobileKey('Alt')});mobileFrozenEvents.add(frozen);return frozen;}
// Use screen pixels so the finger clearance stays constant at any zoom.
function mobilePlacePen(e){
  const offset=mobileTouch.penOffset,n=S.pen?.drag;
  if(!offset||!n)return;
  const {sx,sy}=stagePt(e);
  const w=gridPoint(s2w(clamp(sx+offset.x,5,stage.clientWidth-5),clamp(sy+offset.y,5,stage.clientHeight-5)));
  const first=S.pen.nodes[0];
  offset.closing=S.pen.nodes.length>=3&&Math.hypot(w.x-first.x,w.y-first.y)*S.view.z<=12;
  const target=offset.closing?first:w;
  n.x=target.x;n.y=target.y;S.pen.hover=w;invalidate();
  return offset.closing;
}
function mobileStartSingle(){
  if(mobileTouch.mode!=='pending')return;mobileTouch.checkpoint=mobileCheckpoint();mobileTouch.mode='single';onDown(mobileTouch.first);if(mobileTouch.last!==mobileTouch.first)onMove(mobileTouch.last);
}
function mobileStartPinch(){
  mobileTouch.lastTap=null;mobileCancelSingle();mobileTouch.mode='pinch';const [a,b]=[...mobileTouch.points.values()],r=stage.getBoundingClientRect(),x=(a.clientX+b.clientX)/2-r.left,y=(a.clientY+b.clientY)/2-r.top;
  mobileTouch.pinch={distance:Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)||1,z:S.view.z,wx:(x-S.view.px)/S.view.z,wy:(y-S.view.py)/S.view.z};
}
function mobileMovePinch(){
  if(mobileTouch.points.size!==2)return;const [a,b]=[...mobileTouch.points.values()],r=stage.getBoundingClientRect(),p=mobileTouch.pinch,z=clamp(p.z*Math.hypot(a.clientX-b.clientX,a.clientY-b.clientY)/p.distance,.05,32);
  S.view.z=z;S.view.px=(a.clientX+b.clientX)/2-r.left-p.wx*z;S.view.py=(a.clientY+b.clientY)/2-r.top-p.wy*z;S.autoFit=false;updateZoom();invalidate();
}
function mobileOutsideCanvas(){
  const held=Object.values(mobileMods).some(m=>m.held.size);if(held)return false;
  if(mobile.panel){mobileClosePanel();return true;}if(!$('#projectButtons').hidden){toggleProjectMenu(false);return true;}return false;
}
stage.addEventListener('pointerdown',e=>{
  if(mobileOutsideCanvas()){e.preventDefault();e.stopImmediatePropagation();return;}
  for(const mod of Object.values(mobileMods))for(const h of mod.held.values())h.used=true;
  if(e.pointerType!=='touch')return;e.preventDefault();e.stopImmediatePropagation();stage.setPointerCapture(e.pointerId);stage.focus({preventScroll:true});mobileTouch.points.set(e.pointerId,e);
  if(mobileTouch.points.size===2){mobileStartPinch();return;}if(mobileTouch.points.size>2){mobileTouch.mode='blocked';return;}
  const tap=mobileTouch.lastTap;
  if(tap&&S.tool!=='gradient'&&!REC.armed&&performance.now()-tap.time<350&&Math.hypot(e.clientX-tap.x,e.clientY-tap.y)<24){
    mobileTouch.lastTap=null;mobileTouch.mode='double';mobileTouch.doubleAt=performance.now();
    const transform=mobile.transform;mobile.transform=true;try{onDbl(mobileEvent(e));}finally{mobile.transform=transform;}return;
  }
  mobileTouch.penOffset=null;mobileTouch.first=mobileTouch.last=mobileFreezeEvent(e);mobileTouch.mode='pending';mobileTouch.timer=setTimeout(mobileStartSingle,80);
  if(S.tool==='pen'){
    mobileTouch.hold=setTimeout(()=>{
      if(mobileTouch.mode!=='single'||!S.pen?.drag)return;
      const {sx,sy}=stagePt(mobileTouch.last);
      mobileTouch.penOffset=sy>=115?{x:0,y:-52}:{x:sx<stage.clientWidth/2?52:-52,y:0};
      mobilePlacePen(mobileTouch.last);
    },320);
    return;
  }
  mobileTouch.hold=setTimeout(()=>{
    if(S.drag?.lens||['rotate','scale'].includes(S.drag?.type)||REC.armed||!['pending','single'].includes(mobileTouch.mode)||!['select','node','bone'].includes(S.tool)||Math.hypot(mobileTouch.last.clientX-e.clientX,mobileTouch.last.clientY-e.clientY)>8)return;
    mobileCancelSingle();const p=stagePt(e);if(S.tool==='bone'){skeletonHoverAt(p,false,true);skeletonMenuSync();}else {const hit=hitAt(p.w.x,p.w.y,8);if(hit){S.sel=[{lid:hit.lid,id:hit.id}];selectLayer(hit.lid,true);if(S.tool==='node'&&nodeEditable(hit.o)&&!hit.o.skin&&!hit.o.skel){const n=hitNodePart(hit.o,p.sx,p.sy);if(n?.part==='anchor'){S.nodeSel={ci:n.ci,ni:n.ni};S.kNodeSelection=[n.ci+':'+n.ni];}}refreshProps();invalidate();}mobileEditMenu({x:e.clientX,y:e.clientY});}mobileTouch.mode='menu';
  },550);
},{capture:true,passive:false});
stage.addEventListener('pointermove',e=>{
  if(e.pointerType!=='touch')return;e.preventDefault();e.stopImmediatePropagation();if(!mobileTouch.points.has(e.pointerId))return;mobileTouch.points.set(e.pointerId,e);mobileTouch.last=mobileFreezeEvent(e);
  if(mobileTouch.mode==='pinch'){mobileMovePinch();return;}if(!mobileTouch.first||mobileTouch.mode==='double')return;if(Math.hypot(e.clientX-mobileTouch.first.clientX,e.clientY-mobileTouch.first.clientY)>8)clearTimeout(mobileTouch.hold);if(mobileTouch.mode==='single'){if(mobileTouch.penOffset)mobilePlacePen(e);else onMove(e);}
},{capture:true,passive:false});
function mobileEndTouch(e){
  if(e.pointerType!=='touch')return;e.preventDefault();e.stopImmediatePropagation();if(!mobileTouch.points.has(e.pointerId))return;
  if(e.type==='pointercancel'){mobileTouch.lastTap=null;mobileCancelSingle();}
  else if(['pending','single'].includes(mobileTouch.mode)){
    const first=mobileTouch.first,short=performance.now()-first.timeStamp<350&&Math.hypot(e.clientX-first.clientX,e.clientY-first.clientY)<8;
    mobileStartSingle();
    if(mobileTouch.penOffset&&mobilePlacePen(e)){
      S.pen.nodes.pop(); // The first anchor already belongs to the contour.
      finishPen(true);
    }
    onUp(e);mobileTouch.checkpoint=null;
    mobileTouch.lastTap=short&&!mobileTouch.penOffset?{time:performance.now(),x:e.clientX,y:e.clientY}:null;
  }else mobileTouch.lastTap=null;
  mobileTouch.points.delete(e.pointerId);clearTimeout(mobileTouch.timer);clearTimeout(mobileTouch.hold);if(mobileTouch.points.size)mobileTouch.mode='blocked';else {mobileTouch.mode=null;mobileTouch.first=null;mobileTouch.last=null;mobileTouch.pinch=null;}
}
for(const event of ['pointerup','pointercancel'])stage.addEventListener(event,mobileEndTouch,{capture:true,passive:false});
stage.addEventListener('dblclick',e=>{if(performance.now()-mobileTouch.doubleAt<800){e.preventDefault();e.stopImmediatePropagation();}},true);
stage.addEventListener('lostpointercapture',e=>{if(mobileTouch.points.has(e.pointerId))mobileEndTouch({pointerType:'touch',pointerId:e.pointerId,type:'pointercancel',preventDefault(){},stopImmediatePropagation(){}});});
/* A synthetic click gives touch buttons a consistent activation path. Ignore
   the delayed native compatibility click for that same activation. */
let mobileButtonTouch=null,mobileLastClick=null;
for(const id of ['bUndo','bRedo'])$('#'+id).addEventListener('click',e=>{
  if(mobileTouch.points.size){mobileCancelSingle();mobileTouch.mode='blocked';e.stopImmediatePropagation();}
  mobile.recorded.clear();mobile.recordUntil=0;mobileSyncRecord();
},true);

document.addEventListener('pointerdown',e=>{
  if(e.pointerType!=='touch')return;
  if(mobile.navOwner&&!mobile.navOwner.contains(e.target)){mobile.blocked.add(e.pointerId);e.preventDefault();e.stopImmediatePropagation();return;}
  const b=e.target.closest('button');if(!b||b.disabled||b.dataset.mobileMod||b.closest('#boneMenu')||['boneAngle','boneAngleRemove'].includes(b.id))return;
  mobileButtonTouch={id:e.pointerId,button:b,x:e.clientX,y:e.clientY};
},true);
document.addEventListener('pointerup',e=>{
  if(mobile.blocked.delete(e.pointerId)){e.preventDefault();e.stopImmediatePropagation();return;}
  const p=mobileButtonTouch;if(!p||p.id!==e.pointerId)return;mobileButtonTouch=null;
  if(!p.button.isConnected||p.button.disabled||Math.hypot(e.clientX-p.x,e.clientY-p.y)>10)return;
  mobileLastClick={button:p.button,time:performance.now(),x:e.clientX,y:e.clientY};e.preventDefault();p.button.click();
},true);
document.addEventListener('click',e=>{if(e.isTrusted&&e.detail>0&&mobileLastClick&&performance.now()-mobileLastClick.time<700&&(mobileLastClick.button.contains(e.target)||Math.hypot(e.clientX-mobileLastClick.x,e.clientY-mobileLastClick.y)<14)){e.preventDefault();e.stopImmediatePropagation();}},true);
document.addEventListener('pointercancel',e=>{mobile.blocked.delete(e.pointerId);if(mobileButtonTouch?.id===e.pointerId)mobileButtonTouch=null;},true);

/* Native touch scrolling owns swipes; only a stationary tap selects a frame.
   Long press retains the shared frame actions, without starting a key drag. */
// Anchor the pair on the ruler so other layer cells remain tappable.
const keyArrows=document.createElement('div');
keyArrows.id='mobileKeyArrows';keyArrows.hidden=true;
const timelineBox=mobile.panels.timeline.box;
timelineBox.appendChild(keyArrows);
let keyFocus=null,keyHold=null;
function focusedKey(){
  const f=keyFocus;
  return f&&!timelineBox.hidden&&!S.playing&&!REC.armed&&!S.fsel&&f.layer===curLayer()&&
    !f.layer.locked&&S.frame===f.key.f&&C.kfAt(f.layer,S.frame)===f.key?f:null;
}
function canStepKey(f,dir){
  const to=f.key.f+dir;
  return to>0&&to<S.doc.frames&&!C.kfAt(f.layer,to);
}
function syncKeyArrows(){
  if(mobileFrameHold?.fromArrows)return;
  const f=focusedKey();
  if(!f){keyArrows.hidden=true;keyFocus=null;return;}
  const box=timelineBox.getBoundingClientRect(),r=tlR.getBoundingClientRect(),scroll=tlScroll.getBoundingClientRect();
  const x=r.left+(f.key.f+.5)*CW,left=scroll.left+$('#tlLayers').offsetWidth;
  keyArrows.hidden=x<left||x>scroll.right;
  keyArrows.style.left=(clamp(x-65,left,scroll.right-130)-box.left-1)+'px';
  keyArrows.style.top=(r.top-box.top-3)+'px';
  keyArrows.querySelector('output').textContent=fnum(f.key.f);
  for(const b of keyArrows.querySelectorAll('button'))b.setAttribute('aria-disabled',String(!canStepKey(f,+b.dataset.dir)));
}
function stepKey(hold){
  const f=focusedKey();
  if(!f||f!==hold.focus||!canStepKey(f,hold.dir))return false;
  if(!hold.changed)pushUndo();
  C.moveKeyframe(f.layer,f.key.f,f.key.f+hold.dir);
  hold.changed=true;
  setFrame(f.key.f);syncKeyArrows();
  return true;
}
function finishKeyHold(e){
  if(!keyHold||(e?.pointerId!=null&&e.pointerId!==keyHold.id))return;
  const h=keyHold;keyHold=null;clearTimeout(h.timer);
  if(h.changed)commit();
}
for(const dir of [-1,1]){
  const b=document.createElement('button');b.type='button';b.dataset.dir=dir;
  b.textContent=dir<0?'◀':'▶';b.setAttribute('aria-label','Move keyframe '+(dir<0?'left':'right'));
  if(dir===1)keyArrows.appendChild(document.createElement('output'));
  keyArrows.appendChild(b);
  b.addEventListener('pointerdown',e=>{
    if(e.button!==0||keyHold)return;
    e.preventDefault();e.stopPropagation();b.setPointerCapture(e.pointerId);
    const h=keyHold={focus:focusedKey(),dir,id:e.pointerId};
    function repeat(){if(keyHold===h&&stepKey(h))h.timer=setTimeout(repeat,150);}
    if(stepKey(h))h.timer=setTimeout(repeat,450);
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,finishKeyHold);
  b.addEventListener('keydown',e=>{
    if(e.key!=='Enter'&&e.key!==' ')return;
    e.preventDefault();if(!keyHold&&stepKey({focus:focusedKey(),dir}))commit();
  });
}
window.addEventListener('blur',finishKeyHold);
tlScroll.addEventListener('scroll',syncKeyArrows,{passive:true});
const drawMobileTimeline=drawTimeline;
drawTimeline=()=>{drawMobileTimeline();if(keyFocus)syncKeyArrows();};
let mobileFrameHold=null;
function mobileSelectFrame(e,canvas){
  if(S.playing)stopPlay();
  const c=cellAt(e,canvas),l=canvas===tlC?layers().slice().reverse()[c.row]:null;
  if(e.shiftKey||mobileKey('Shift')){
    const all=canvas===tlR,from=S.fsel&&S.fsel.all===all&&(all||S.fsel.lid===l?.id)?S.fsel.anchor:S.frame;
    S.fsel={a:Math.min(from,c.f),b:Math.max(from,c.f),anchor:from,all,...(!all&&l?{lid:l.id}:{})};
  }else S.fsel=null;
  if(l&&!S.fsel&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&e.clientX-tlC.getBoundingClientRect().left<S.doc.frames*CW)resolvePending(l,c.f);
  if(l)selectLayer(l.id);setFrame(c.f);
  const key=l&&c.f>0&&!S.fsel&&C.kfAt(l,c.f);
  keyFocus=key?{layer:l,key}:null;
  drawTimeline();syncKeyArrows();
}
const peek=document.createElement('div'),mini=document.createElement('canvas'),caption=document.createElement('div');
peek.id='mobileFramePeek';peek.hidden=true;peek.append(mini,caption);document.body.appendChild(peek);
function previewTouchFrame(h,f,layer){
  const d=S.doc,z=Math.min(190/d.w,innerWidth*.5/d.w,innerHeight*.27/d.h);
  mini.width=Math.max(1,Math.round(d.w*z*2));mini.height=Math.max(1,Math.round(d.h*z*2));
  mini.style.width=mini.width/2+'px';mini.style.height=mini.height/2+'px';
  const ctx=mini.getContext('2d');
  ctx.scale(mini.width/d.w,mini.height/d.h);ctx.fillStyle=d.bg;ctx.fillRect(0,0,d.w,d.h);
  ctx.transform(...C.cameraMatrix(d,f));
  if(!layer)drawFrameObjs(ctx,f);
  else {
    try{
      const entries=C.evalDoc(outputDocument(d),f).filter(e=>e.layer.id===layer.id);
      C.drawUnits(ctx,entries,{});
    }finally{C.setLib(d.lib);C.setSkeletonScope(d.layers);}
  }
  h.label=(layer?'Layer '+(layers().indexOf(layer)+1)+' · ':'')+'Frame '+fnum(f);
  caption.textContent=h.label;peek.hidden=false;
  const w=peek.offsetWidth,b=peek.offsetHeight;
  peek.style.left=clamp(h.x-w/2,6,innerWidth-w-6)+'px';
  peek.style.top=(h.y>b+56?h.y-b-48:Math.min(innerHeight-b-6,h.y+58))+'px';
}
function endFrameTouch(){
  const h=mobileFrameHold;
  clearTimeout(h?.timer);clearTimeout(h?.menuTimer);clearInterval(h?.edge);
  mobileFrameHold=null;peek.hidden=true;
  if(h?.fromArrows)syncKeyArrows();
}
window.addEventListener('blur',endFrameTouch);
function scrubMobile(h,f){
  f=clamp(f,0,S.doc.frames-1);
  if(h.last===f)return;
  if(h.fromArrows)keyHead.textContent=fnum(f);
  h.last=f;setFrame(f);drawTimeline();previewTouchFrame(h,f);
}
const keyHead=keyArrows.querySelector('output');
for(const canvas of [tlC,tlR,keyHead])for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{
  if(e.pointerType!=='touch')return;
  e.stopImmediatePropagation();
  if(type==='pointerdown'){
    endFrameTouch();
    if(!e.isPrimary)return;
    const c=cellAt(e,canvas===tlC?tlC:tlR);
    const h={id:e.pointerId,x:e.clientX,y:e.clientY,scroll:tlScroll.scrollLeft,start:S.frame};
    mobileFrameHold=h;
    if(canvas===keyHead||(canvas===tlR&&c.f===S.frame&&!mobileKey('Shift'))){
      if(S.playing)stopPlay();
      h.scrub=true;h.fromArrows=canvas===keyHead;S.fsel=null;
      if(!h.fromArrows){keyFocus=null;keyArrows.hidden=true;}
      canvas.setPointerCapture(h.id);
      scrubMobile(h,S.frame);
      h.edge=setInterval(()=>{if(h.dir)scrubMobile(h,S.frame+h.dir);},125);
    }else if(canvas===tlC){
      const layer=layers().slice().reverse()[c.row];
      if(layer)h.timer=setTimeout(()=>{
        h.preview=true;previewTouchFrame(h,c.f,layer);
        h.menuTimer=setTimeout(()=>{h.menu=true;caption.textContent=h.label+' · Menu';},320);
      },260);
    }
    return;
  }
  const h=mobileFrameHold;if(!h||h.id!==e.pointerId)return;
  if(type==='pointermove'){
    const dx=e.clientX-h.x;
    if(h.scrub){
      const r=tlScroll.getBoundingClientRect();
      h.dir=Math.abs(dx)<9?0:e.clientX<r.left+$('#tlLayers').offsetWidth+20?-1:e.clientX>r.right-20?1:0;
      scrubMobile(h,h.start+Math.round((dx+tlScroll.scrollLeft-h.scroll)/CW));
    }else if(Math.hypot(dx,e.clientY-h.y)>8||h.moved){
      h.moved=true;clearTimeout(h.timer);clearTimeout(h.menuTimer);peek.hidden=true;
      if(canvas===tlR)tlScroll.scrollLeft=h.scroll-dx;
    }
    return;
  }
  endFrameTouch();
  if(type!=='pointerup'||h.moved)return;
  if(h.scrub){keyFocus=null;keyArrows.hidden=true;return;}
  if(h.menu)mobileFrameMenu(e);
  else if(!h.preview)mobileSelectFrame(e,canvas);
},{capture:true,passive:true});
function mobileFrameMenu(e){
  keyFocus=null;keyArrows.hidden=true;
  const c=cellAt(e,tlC),l=layers().slice().reverse()[c.row];if(!l)return;
  const saved={frame:S.frame,layer:S.layerId,sel:S.sel.map(q=>({...q})),range:S.fsel&&{...S.fsel}};
  const {a,b}=onionRange(l,c.f);
  function reference(remove){
    setFrame(saved.frame);selectLayer(saved.layer,true);
    S.sel=saved.sel;S.fsel=saved.range;pruneSel();refreshProps();invalidate();
    onionPinFrames(l,c.f,remove);
  }
  selectLayer(l.id);setFrame(c.f);
  showMenu(null,[{label:'Copy Frames',disabled:l.locked,fn:()=>copySelectedFrames(l,c.f)},{label:'Cut Selected Frames',disabled:l.locked,fn:()=>cutSelectedFrames(l,c.f)},{label:'Paste Frames',disabled:l.locked||!copiedFrames,fn:()=>pasteSelectedFrames(l,c.f)},{label:'Clear Selected Frames',disabled:l.locked,fn:()=>clearSelectedFrames(l,c.f)},'-',
    {label:'Light as onion skin',fn:()=>reference(false)},
    {label:'Remove onion skin references',disabled:!onionPins().some(f=>f>=a&&f<=b),fn:()=>reference(true)},
    '-',...['frame','key','blank','rmframe','clearkey','motion','shape','notween'].map((kind,i)=>({label:['Insert frame','Insert keyframe','Insert blank keyframe','Remove selected frames','Clear keyframe','Create motion tween','Create shape tween','Remove tween'][i],disabled:l.locked,fn:()=>frameAction(kind)}))],{x:e.clientX,y:e.clientY});
}
const mobileTailGrip=document.createElement('div');mobileTailGrip.id='mobileTailGrip';mobileTailGrip.tabIndex=0;mobileTailGrip.setAttribute('role','slider');mobileTailGrip.setAttribute('aria-label','Animation end frame');mobileTailGrip.title='Drag to change animation length';$('.tl-inner').appendChild(mobileTailGrip);
function mobileSyncTail(){
  mobileTailGrip.style.left=('calc(var(--layer-width) + '+(S.doc.frames*CW-6)+'px)');mobileTailGrip.style.top=RULER+'px';mobileTailGrip.style.height=(layers().length*RH)+'px';
  mobileTailGrip.style.backgroundSize='100% '+RH+'px';mobileTailGrip.setAttribute('aria-valuemin',timelineTailMinimum());mobileTailGrip.setAttribute('aria-valuenow',S.doc.frames);mobileTailGrip.setAttribute('aria-valuetext',S.doc.frames+' frames');mobileTailGrip.hidden=REC.armed;
}
const mobileNativeSizeTimeline=sizeTimeline;sizeTimeline=()=>{mobileNativeSizeTimeline();mobileSyncTail();};
mobileTailGrip.addEventListener('pointerdown',e=>{
  if(e.button!==0||REC.armed)return;e.preventDefault();e.stopPropagation();if(S.playing)stopPlay();
  tlDrag={type:'tail',frames:S.doc.frames,min:timelineTailMinimum(),frame:S.frame,fsel:S.fsel,keys:layers().map(l=>[l,l.kfs.slice()]),owner:onionOwner(),originalPins:onionOwner().onionFrames,pins:onionPins().slice(),clientX:e.clientX,offset:e.clientX-tlC.getBoundingClientRect().left-(S.doc.frames*CW-CW/2)};
  mobileTailGrip.setPointerCapture(e.pointerId);tlDrag.raf=requestAnimationFrame(timelineTailScroll);
});
mobileTailGrip.addEventListener('pointermove',e=>{if(tlDrag?.type==='tail'){e.preventDefault();timelineTailMove(e);}});
mobileTailGrip.addEventListener('pointerup',()=>timelineTailEnd());
for(const type of ['pointercancel','lostpointercapture'])mobileTailGrip.addEventListener(type,()=>timelineTailEnd(true));
mobileTailGrip.addEventListener('keydown',e=>{if(REC.armed||!['ArrowLeft','ArrowRight'].includes(e.key))return;e.preventDefault();const n=Math.max(timelineTailMinimum(),S.doc.frames+(e.key==='ArrowLeft'?-1:1));if(n===S.doc.frames)return;pushUndo();S.doc.frames=n;S.frame=Math.min(S.frame,n-1);commit();});
mobileSyncTail();
const nativeProjectToggle=toggleProjectMenu;toggleProjectMenu=open=>{const expanded=typeof open==='boolean'?open:$('#projectToggle').getAttribute('aria-expanded')!=='true';if(expanded)mobileClosePanel();nativeProjectToggle(expanded);};
$('#projectToggle').innerHTML='<svg viewBox="0 0 20 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M6 3h11v15H6zM3 6v15h11"/></svg>';
let mobileProjectDrag=null;
$('#projectToggle').addEventListener('pointerdown',e=>{mobileProjectDrag={x:e.clientX,y:e.clientY,bottom:stageH-$('#projectDrawer').offsetTop-$('#projectDrawer').offsetHeight};e.currentTarget.setPointerCapture(e.pointerId);});
$('#projectToggle').addEventListener('pointermove',e=>{if(!mobileProjectDrag)return;if(Math.abs(e.clientY-mobileProjectDrag.y)>12){mobileProjectDrag.moved=true;$('#projectDrawer').style.bottom=clamp(mobileProjectDrag.bottom+mobileProjectDrag.y-e.clientY,70,Math.max(70,stageH-$('#projectDrawer').offsetHeight-60))+'px';}});
for(const event of ['pointerup','pointercancel'])$('#projectToggle').addEventListener(event,()=>{if(mobileProjectDrag?.moved)mobileLastClick={button:$('#projectToggle'),time:performance.now()};mobileProjectDrag=null;});
const nativeMobileLoad=loadDoc;loadDoc=doc=>{nativeMobileLoad(doc);mobile.recorded.clear();mobile.recordUntil=0;mobileSyncRecord();};
const nativeSwitchProject=switchProject;switchProject=id=>{nativeSwitchProject(id);mobileClosePanel();toggleProjectMenu(false);mobileSyncRecord();};
const nativeOpenProject=openProjectDoc;openProjectDoc=(...args)=>{nativeOpenProject(...args);mobileClosePanel();toggleProjectMenu(false);mobileSyncRecord();};
window.addEventListener('blur',()=>{if(mobileTouch.points.size)mobileCancelSingle();mobileTouch.points.clear();mobileTouch.mode=null;for(const mod of Object.values(mobileMods))mod.held.clear();mobileSyncModifiers();});
let mobileViewportFrame=0;
function mobileViewport(){
  cancelAnimationFrame(mobileViewportFrame);mobileViewportFrame=requestAnimationFrame(()=>{
    const v=window.visualViewport,root=$('#app');
    root.style.width=(v?.width||window.innerWidth)+'px';root.style.height=(v?.height||window.innerHeight)+'px';root.style.left=(v?.offsetLeft||0)+'px';root.style.top=(v?.offsetTop||0)+'px';
    resizeStage();for(const p of Object.values(mobile.panels))if(!p.box.hidden)mobilePlacePanel(p,p.id==='tools');if(S.autoFit)fitView();
  });
}
window.addEventListener('resize',mobileViewport);window.visualViewport?.addEventListener('resize',mobileViewport);window.visualViewport?.addEventListener('scroll',mobileViewport);
window.addEventListener('pageshow',mobileViewport);document.addEventListener('visibilitychange',()=>{if(!document.hidden){mobile.navOwner=null;mobile.blocked.clear();mobileViewport();}});
mobileViewport();

setTool('select');mobileSyncModifiers();mobileSyncRecord();requestAnimationFrame(()=>{resizeStage();fitView();refreshAll();});

// Keep the ray count clear of the outer editing ring, including scaled stars.
const mobileDrawStar=starDraw;
// Edit a local, upright copy so even very small stars have full-size handles.
starHUD();
// One clock, separate sample geometry. Never touch the edited star or its history.
function starButtonDemos(box){
  const samples=[],base=C.starContour(C.starDefaults(24));
  for(const key of ['clip','left','right','inner','gap','outerAngle','innerAngle']){
    const b=box.querySelector('[data-handle="'+key+'"]'),icon=document.createElement('canvas');
    b.setAttribute('aria-label',b.textContent);
    icon.setAttribute('aria-hidden','true');
    icon.width=icon.height=168;
    b.replaceChildren(icon);
    samples.push([key,icon.getContext('2d')]);
  }
  function draw(key,ctx,t){
    const a=C.starDefaults(24);
    let point=0;
    switch(key){
      case 'clip':a.clip-=6.5*t;break;
      case 'left':case 'right':{
        // Move the upper corner diagonally outwards and down in equal steps.
        const d=7*t;
        a.corners[key]={turn:(key==='left'?-1:1)*Math.atan2(d,24-d),depth:1-Math.hypot(d,24-d)/24};
        point=key==='left'?0:1;break;
      }
      case 'inner':a.inner+=8.2*t;point=3;break;
      case 'gap':a.gap=.39*t;point=3;break;
      case 'outerAngle':a.outerAngle+=.52*t;break;
      case 'innerAngle':a.innerAngle+=.52*t;point=3;break;
    }
    const contour=C.starContour(a),n=contour.nodes[point];
    ctx.setTransform(3,0,0,3,84,86);ctx.clearRect(-28,-29,56,57);
    ctx.lineJoin='round';ctx.lineWidth=1.25;ctx.strokeStyle='#768299';ctx.setLineDash([2.4,2]);
    ctx.beginPath();C.tracePath(ctx,[base]);ctx.stroke();
    ctx.setLineDash([]);ctx.strokeStyle='#10152c';ctx.lineWidth=2;
    ctx.beginPath();C.tracePath(ctx,[contour]);ctx.stroke();
    const x=key==='clip'?(n.x+contour.nodes[1].x)/2:n.x;
    ctx.beginPath();ctx.arc(x,n.y,3.3,0,2*Math.PI);ctx.fillStyle='#ffed36';ctx.fill();ctx.lineWidth=1.25;ctx.stroke();
  }
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  let timer=0,enabled=false;
  function refresh(){
    clearInterval(timer);timer=0;
    if(!enabled||document.hidden||!box.open)return;
    const start=performance.now();
    function frame(){
      const phase=((performance.now()-start)%2500)/2500;
      const t=reduce.matches?1:.5-.5*Math.cos(Math.PI*clamp((Math.min(phase,1-phase)-.06)/.36,0,1));
      for(const [key,ctx] of samples)draw(key,ctx,t);
    }
    frame();if(!reduce.matches)timer=setInterval(frame,1000/12);
  }
  document.addEventListener('visibilitychange',refresh);
  reduce.addEventListener('change',refresh);
  box.addEventListener('close',()=>{
    clearInterval(timer);document.removeEventListener('visibilitychange',refresh);
    reduce.removeEventListener('change',refresh);
  },{once:true});
  return on=>{
    enabled=on;
    box.querySelector('section').classList.toggle('starDemos',on);
    refresh();
  };
}
const starEditButton=document.createElement('button');
starEditButton.textContent='⚙ Edit';
starEditButton.onclick=()=>{
  const one=starSelection(true);if(!one)return;
  if(REC.armed)return protest('Leave Record mode to change Star/Cog controls.');
  const draft=clone(one.o),past=[],future=[];
  draft.t={x:0,y:0,sx:1,sy:1,r:0};
  // Size and grid stay relative to opening the editor. The ghost follows each control.
  const originalRadius=draft.star.outer;
  let outline,ghostShape;
  function captureGhost(){
    ghostShape=JSON.stringify(draft.star);
    outline=new Path2D();
    const nodes=C.starContour(draft.star).nodes;
    outline.moveTo(nodes[0].x,nodes[0].y);
    nodes.forEach((n,i)=>{
      const next=nodes[(i+1)%nodes.length];
      outline.bezierCurveTo(n.x+n.ox,n.y+n.oy,next.x+next.ix,next.y+next.iy,next.x,next.y);
    });
    outline.closePath();
  }
  const labels={outer:'Outer radius',clip:'Trim tips',left:'Left tip',right:'Right tip',inner:'Inner radius',gap:'Valley width',outerAngle:'Turn tips',innerAngle:'Turn valleys',points:'Star points'};
  const roles=['tip','right','root','left'];
  Object.assign(labels,{cLeft:'Left curve',cRight:'Right curve',cTip:'Tip curve',cRoot:'Valley curve'});
  const roleOf=key=>key.startsWith('c')&&roles.find(r=>r===key.slice(1).toLowerCase());
  const box=document.createElement('dialog');
  box.id='starEditor';
  box.innerHTML=`<header><button>Back</button><button>Undo</button><button>Redo</button><button class="primary">Done</button></header>
    <strong>Drag a control to adjust</strong><div class="starView"><canvas></canvas><button class="starBackground" aria-label="Change background"></button><button class="straight" hidden>Straighten</button></div>
    <aside aria-label="Star points" role="spinbutton" aria-valuemin="3" aria-valuemax="64"><div></div></aside>
    <section>${Object.entries(labels).map(([k,v])=>'<button data-handle="'+k+'">'+v+'</button>').join('')}<button class="curveMenu">Curves</button><button class="templateMenu">▦ Templates</button><button class="tipMenu">Tip nodes</button></section>
    <div class="tipList" hidden></div>`;
  document.body.append(box);
  const [back,undo,redo,done]=box.querySelectorAll('header button'),canvas=box.querySelector('canvas'),title=box.querySelector('strong');
  let active='',drag=null,zoom=1,curves=false;
  const backgrounds=['Grid','Transparency','White'],pref='oskyn.starBackground';
  const bg=box.querySelector('.starBackground'),straight=box.querySelector('.straight');
  let background='Grid';
  try{const saved=localStorage.getItem(pref);if(backgrounds.includes(saved))background=saved;}catch{}
  bg.onclick=()=>{
    background=backgrounds[(backgrounds.indexOf(background)+1)%3];
    try{localStorage.setItem(pref,background);}catch{}
    paint();
  };
  box.querySelector('.curveMenu').onclick=()=>{curves=true;mode('');};
  straight.onclick=()=>{
    const role=roleOf(active);
    if(!role||drag)return;
    const a=clone(draft.star);
    a.curves[role]={bend:0,slide:0};
    past.push(draft.star);future.length=0;restore(a);
  };
  const demos=starButtonDemos(box);
  const tipMenu=box.querySelector('.tipMenu'),tipList=box.querySelector('.tipList');
  const templates=box.querySelector('.templateMenu');
  templates.onclick=()=>{
    demos(false);
    const gallery=starGallery(draft.star,shape=>{
      past.push(draft.star);future.length=0;restore(shape);
    });
    gallery.addEventListener('close',()=>{if(box.open)mode('');},{once:true});
  };
  let browsingTips=false;
  tipMenu.onclick=()=>{browsingTips=true;mode('');};
  function showTips(){
    const n=draft.star.tipNodes?.length||0;
    tipMenu.hidden=curves||(!n&&!tipReady(draft.star));
    templates.style.gridColumn=tipMenu.hidden?'1/-1':'span 2';
    tipList.hidden=!browsingTips||!!active;
    box.querySelector('section').hidden=browsingTips;
    if(tipList.hidden)return;
    const pos=tipList.scrollTop;tipList.replaceChildren();
    for(let i=0;i<n;i++){
      const b=document.createElement('button');b.textContent='Tip node '+(i+1);
      labels['extra'+i]=b.textContent;b.onclick=()=>mode('extra'+i);tipList.append(b);
    }
    const add=document.createElement('button');add.textContent=n?'Add more':'Add tip node';
    add.disabled=!tipReady(draft.star);
    add.onclick=()=>{
      const a=clone(draft.star);C.addStarTip(a);
      past.push(draft.star);future.length=0;restore(a);
      tipList.scrollTop=tipList.scrollHeight;mode('extra'+n);
    };
    tipList.append(add);tipList.scrollTop=pos;
  }
  function available(role){
    const i=roles.indexOf(role),ns=C.starContour(draft.star,true).nodes;
    return Math.hypot(ns[i].x-ns[i+1].x,ns[i].y-ns[i+1].y)>1e-6*draft.star.outer;
  }
  function backdrop(ctx,w,h){
    bg.textContent=background;
    canvas.classList.toggle('checker',background==='Transparency');
    if(background!=='Grid')return;
    let step=originalRadius*zoom/5;
    if(!(step>0))return;
    while(step<2)step*=5;
    ctx.save();
    for(let i=-Math.ceil(Math.max(w,h)/step/2);i<=Math.ceil(Math.max(w,h)/step/2);i++){
      ctx.strokeStyle=i%5?'#e4e9ef':'#bac6d3';
      const x=i*step;
      ctx.beginPath();ctx.moveTo(x,-h/2);ctx.lineTo(x,h/2);
      ctx.moveTo(-w/2,x);ctx.lineTo(w/2,x);ctx.stroke();
    }
    ctx.restore();
  }
  const wheel=box.querySelector('aside'),count=box.querySelector('[data-handle="points"]');
  // iOS may provide native switch feedback even when vibrate() is unavailable.
  const tick=document.createElement('label');
  tick.hidden=true;tick.innerHTML='<input type="checkbox" switch tabindex="-1">';
  box.append(tick);
  let lastTick=-Infinity,coast=0;
  function spin(value){
    const points=clamp(Math.round(value),3,64);
    if(points===draft.star.points)return;
    const now=performance.now();
    if(now-lastTick>45){
      lastTick=now;
      if(navigator.vibrate)navigator.vibrate(8);
      else if('switch' in tick.firstChild)tick.click();
    }
    restore({...draft.star,points});
  }
  function handle(a,key){
    if(key.startsWith('extra')){
      const k=Number(key.slice(5)),n=draft.contours[0].nodes[tipIndex(a,k)];
      return {kind:'extra',tooth:0,k,x:n.x,y:n.y};
    }
    const role=roleOf(key);
    if(role)return {kind:'curve',role,ni:roles.indexOf(role),t:.5,x:0,y:0};
    const step=2*Math.PI/a.points,root=a.innerAngle+step/2;
    if(key==='left'||key==='right'){
      const ni=key==='left'?0:1,n=C.starContour(a,true).nodes[ni];
      return {side:key,ni,x:n.x,y:n.y};
    }
    const kind=key.replace('Angle',''),r=kind==='gap'?a.inner:a[kind];
    const angle=kind==='gap'?root+a.gap*step:kind==='inner'?root:a.outerAngle;
    return {kind,root,x:r*Math.cos(angle),y:r*Math.sin(angle)};
  }
  function paint(){
    if(active.startsWith('extra')&&!draft.star.tipNodes?.[Number(active.slice(5))]){mode('');return;}
    showTips();
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=window.devicePixelRatio||1;
    if(!w||!h)return;
    if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
      canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    }
    const ctx=canvas.getContext('2d'),a=draft.star;
    ctx.resetTransform();ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.scale(dpr,dpr);ctx.translate(w/2,h/2);
    const compare=active==='outer'||active==='clip'||a.outer!==originalRadius||a.clip!==one.o.star.clip;
    const space=Math.min(w,h);
    // Leave room to grow before fitting the view. Never zoom in on a shrinking star.
    zoom=compare?Math.min(space*.32/originalRadius,space*.43/a.outer):space*.42/a.outer;
    const b=localBounds(draft),t=one.o.t;
    const reach=Math.max(-b.x0,b.x1,-b.y0,b.y1);
    zoom=Math.min(zoom,space*.45/reach);
    backdrop(ctx,w,h);
    ctx.save();ctx.scale(zoom,zoom);C.drawObj(ctx,draft,{});ctx.restore();
    const changed=ghostShape!==JSON.stringify(a);
    if(changed){
      ctx.save();ctx.scale(zoom,zoom);
      ctx.setLineDash([5/zoom,4/zoom]);
      ctx.strokeStyle='#ffffffdf';ctx.lineWidth=3/zoom;ctx.stroke(outline);
      ctx.strokeStyle='#475569';ctx.lineWidth=1.5/zoom;ctx.stroke(outline);
      ctx.restore();
    }
    const width=Math.abs((b.x1-b.x0)*t.sx),height=Math.abs((b.y1-b.y0)*t.sy);
    title.dataset.size=width.toFixed(1)+' × '+height.toFixed(1)+' px  ·  Outer radius '+Math.round(100*a.outer/originalRadius)+'%';
    title.dataset.compare=String(changed);
    count.textContent='Star points · '+a.points;
    if(active==='points'){
      wheel.setAttribute('aria-valuenow',a.points);
      wheel.firstChild.innerHTML=[-2,-1,0,1,2].map(i=>{
        const n=a.points+i;
        return '<span>'+(n>=3&&n<=64?n:'')+'</span>';
      }).join('');
    }else if(roleOf(active)){
      const role=roleOf(active),ns=draft.contours[0].nodes,c=a.curves[role];
      straight.disabled=!c.bend&&!c.slide;
      ctx.save();ctx.scale(zoom,zoom);ctx.beginPath();
      const extra=a.tipNodes?.length||0;
      for(let i=0;i<ns.length;i++){
        if(Math.max(0,i%(4+extra)-extra)!==roles.indexOf(role))continue;
        const n=ns[i],m=ns[(i+1)%ns.length];
        ctx.moveTo(n.x,n.y);
        ctx.bezierCurveTo(n.x+n.ox,n.y+n.oy,m.x+m.ix,m.y+m.iy,m.x,m.y);
      }
      ctx.strokeStyle='#493900';ctx.lineWidth=5/zoom;ctx.stroke();
      ctx.strokeStyle='#ffe737';ctx.lineWidth=3/zoom;ctx.stroke();ctx.restore();
    }else if(active){
      const p=handle(a,active);
      ctx.beginPath();ctx.arc(p.x*zoom,p.y*zoom,9,0,2*Math.PI);
      ctx.fillStyle='#ffec33';ctx.fill();ctx.strokeStyle='#202039';ctx.lineWidth=2;ctx.stroke();
    }
    if(curves)for(const button of box.querySelectorAll('[data-handle^="c"]')){
      const role=roleOf(button.dataset.handle);if(role)button.disabled=!available(role);
    }
    ctx.save();ctx.translate(-w/2,-h/2);
    ctx.fillStyle='rgba(20,27,42,.88)';ctx.fillRect(6,6,Math.min(138,w-12),44);
    ctx.fillStyle='white';ctx.font='bold 16px system-ui';
    ctx.fillText('Radius '+Math.round(100*a.outer/originalRadius)+'%',13,25,124);
    ctx.font='12px system-ui';ctx.fillText(width.toFixed(1)+' × '+height.toFixed(1)+' px',13,42,124);
    ctx.restore();
    undo.disabled=!past.length;redo.disabled=!future.length;
  }
  function mode(key){
    if(!active||!key)captureGhost();
    active=key;box.classList.toggle('adjust',!!key);
    box.classList.toggle('counting',key==='points');
    title.textContent=key==='points'?'Star points · Swipe up or down':key?labels[key]+' · Swipe anywhere':'Tap or drag a control';
    if(curves&&!key)title.textContent='Curves · Tap or drag an edge type';
    straight.hidden=!roleOf(key);
    for(const button of box.querySelectorAll('section button'))button.hidden=!!roleOf(button.dataset.handle||'')!==curves;
    if(browsingTips&&!key)title.textContent='Tip nodes · Select a point';
    demos(!key&&!curves&&!browsingTips);
    done.hidden=!!key;back.textContent=key||curves||browsingTips?'Back':'Cancel';paint();
  }
  function restore(a){
    draft.star=a;draft.contours=[C.starContour(a)];
    if(!active)captureGhost();
    paint();
  }
  function travel(from,to){
    if(!drag&&from.length){
      to.push(draft.star);restore(from.pop());
      if(roleOf(active)&&!available(roleOf(active)))mode('');
    }
  }
  undo.onclick=()=>travel(past,future);redo.onclick=()=>travel(future,past);
  back.onclick=()=>{if(!drag){if(active)mode('');else if(curves||browsingTips){curves=false;browsingTips=false;mode('');}else box.close();}};
  box.oncancel=e=>{e.preventDefault();back.click();};
  done.onclick=()=>{
    if(drag)return;
    if(JSON.stringify(one.o.star)!==JSON.stringify(draft.star)){
      pushUndo();C.ensureEditable(getLayer(one.lid),S.frame);
      const o=findEditable(one.lid,one.id);o.star=draft.star;o.contours=draft.contours;commit();
    }
    box.close();
  };
  box.onpointerdown=e=>{
    if(coast)stopSpin();
    if(drag||!e.isPrimary||e.button!==0||e.target.closest('header'))return;
    if(e.target.closest('.starView button')||e.target.disabled)return;
    const key=active||e.target.dataset.handle;if(!key)return;
    drag={key,id:e.pointerId,x:e.clientX,y:e.clientY,base:clone(draft.star),hit:key==="points"?null:handle(draft.star,key),lastY:e.clientY,time:e.timeStamp};
    box.setPointerCapture(e.pointerId);
  };
  box.onpointermove=e=>{
    const d=drag;if(!d||d.id!==e.pointerId)return;
    const dx=e.clientX-d.x,dy=e.clientY-d.y;
    if(!d.scale){
      if(Math.hypot(dx,dy)<7)return;
      mode(d.key);d.scale=zoom;
    }
    // Reuse the stage solver with relative coordinates and no document edits.
    if(d.key==='points'){
      d.speed=(d.lastY-e.clientY)/Math.max(12,e.timeStamp-d.time);
      d.lastY=e.clientY;d.time=e.timeStamp;
      d.value=clamp(d.base.points-dy/36,3,64);
      spin(d.value);
      wheel.firstChild.style.transform='translateY('+((draft.star.points-d.value)*36)+'px)';
      return;
    }
    const prev=S.drag,h=d.hit;
    try{
      S.drag={started:true,o:draft,base:d.base,hit:h,inv:[1,0,0,1,0,0],p0:[h.x,h.y]};
      starDrag({x:h.x+dx/d.scale,y:h.y+dy/d.scale},{shiftKey:d.key.endsWith('Angle')});
    }finally{S.drag=prev;}
    paint();
  };
  function finish(e){
    if(!drag||e.pointerId!==drag.id)return;
    const d=drag;
    if(!d.scale){
      drag=null;
      if(e.type==='pointerup'&&!active)mode(d.key);
      return;
    }
    if(d.key==='points'&&e.type==='pointerup'&&e.timeStamp-d.time<80&&Math.abs(d.speed)>.35){
      let t=performance.now(),v=clamp(d.speed,-3,3);
      function roll(now){
        const dt=clamp(now-t,1,40);t=now;
        v*=Math.exp(-dt/130);d.value+=v*dt/36;
        spin(d.value);
        wheel.firstChild.style.transform='translateY('+((draft.star.points-clamp(d.value,3,64))*36)+'px)';
        if(Math.abs(v)<.08||d.value<=3||d.value>=64)stopSpin();
        else coast=requestAnimationFrame(roll);
      }
      coast=requestAnimationFrame(roll);return;
    }
    endGesture(e.type);
  }
  function stopSpin(){
    cancelAnimationFrame(coast);coast=0;endGesture('pointerup');
  }
  function endGesture(type){
    const d=drag;drag=null;wheel.firstChild.style.transform='';
    if(type!=='pointerup'){restore(d.base);return;}
    if(JSON.stringify(d.base)!==JSON.stringify(draft.star)){
      past.push(d.base);future.length=0;
    }
    paint();
  }
  box.onpointerup=box.onpointercancel=finish;
  box.onlostpointercapture=e=>{if(!coast)finish(e);};
  box.onkeydown=e=>e.stopPropagation();
  const observer=new ResizeObserver(paint);
  box.onclose=()=>{observer.disconnect();box.remove();};
  box.showModal();observer.observe(canvas);mode('');
};
starCountHUD.append(starEditButton);
const gradientPlus=document.createElement('button');
gradientPlus.id='gradientPlus';gradientPlus.hidden=true;gradientPlus.type='button';
gradientPlus.textContent='+';gradientPlus.setAttribute('aria-label','Add one gradient colour');
document.body.appendChild(gradientPlus);
gradientPlus.onclick=()=>{
  const one=singleSel();if(!one)return;
  S.gradientAdd=S.gradientAdd===one.id?null:one.id;
  gradientPlus.setAttribute('aria-pressed',String(!!S.gradientAdd));invalidate();
};
function mobileGradientButton(){
  const one=S.tool==='gradient'&&!S.playing&&singleSel();
  if(REC.armed||!one||!gradEditing(one.o)||getLayer(one.lid).locked){
    gradientPlus.hidden=true;S.gradientAdd=null;return;
  }
  if(S.gradientAdd!==one.id)S.gradientAdd=null;
  gradientPlus.hidden=false;
  gradientPlus.setAttribute('aria-pressed',String(!!S.gradientAdd));
  const rect=stage.getBoundingClientRect(),safe=mobileSafe();
  const pts=gradPts(one.o).map(q=>w2s(q.x,q.y));
  const [x,y]=pts[0],left=safe.left+28,right=stageW-safe.right-28;
  const top=safe.top+86,bottom=Math.max(top,stageH-safe.bottom-100);
  const candidates=[[0,-56],[-56,0],[56,0],[0,56],[-48,-48],[48,48]].map(([u,v])=>[clamp(x+u,left,right),clamp(y+v,top,bottom)]);
  const [a,b]=candidates.find(([u,v])=>pts.every(([px,py])=>Math.hypot(u-px,v-py)>40))||candidates[0];
  gradientPlus.style.left=rect.left+a-21+'px';gradientPlus.style.top=rect.top+b-21+'px';
}
starDraw=ctx=>{
  mobileGradientButton();
  mobileDrawStar(ctx);
  // Select mode can hide transform handles without hiding the shape editor.
  const one=starSelection(true);
  if(S.playing||!one)return;
  starCountHUD.style.display='block';
  const o=one.o,m=matOf(o.t),r=o.star.outer*S.view.z;
  const [cx,cy]=starPoint(o,0,0),rx=r*Math.hypot(m[0],m[2]),ry=r*Math.hypot(m[1],m[3]);
  const safe=mobileSafe(),rect=stage.getBoundingClientRect();
  const w=starCountHUD.offsetWidth,h=starCountHUD.offsetHeight;
  const L=safe.left+6,R=stageW-safe.right-6-w,T=safe.top+(mobileCommands.hidden?60:108),B=Math.max(T,stageH-safe.bottom-72-h);
  const midX=clamp(cx-w/2,L,R),midY=clamp(cy-h/2,T,B);
  const [sx]=w2s(S.doc.w/2,S.doc.h/2);
  const sides=[[cx+rx+14,midY],[cx-rx-14-w,midY]];
  if(cx>sx)sides.reverse();
  const options=[...sides,[midX,cy-ry-14-h],[midX,cy+ry+14]];
  const obstacles=['mobileToolsToggle','mobilePropsToggle','projectToggle'].map(id=>$('#'+id).getBoundingClientRect());
  const clear=([x,y])=>x>=L&&x<=R&&y>=T&&y<=B&&!obstacles.some(b=>x+rect.left<b.right&&x+rect.left+w>b.left&&y+rect.top<b.bottom&&y+rect.top+h>b.top);
  for(const [x,y] of sides)for(const offset of [-1,1])options.push([x,clamp(y+offset*(h+42),T,B)]);
  const corners=[[L,T],[R,T],[L,B],[R,B]];
  const distance=([x,y])=>Math.hypot((cx-clamp(cx,x,x+w))/(rx||1),(cy-clamp(cy,y,y+h))/(ry||1));
  const [x,y]=options.find(clear)||corners.filter(clear).sort((a,b)=>distance(b)-distance(a))[0]||[R,T];

  starCountHUD.style.left=rect.left+clamp(x,L,R)+'px';
  starCountHUD.style.top=rect.top+clamp(y,T,B)+'px';
};

// Keep rotation available without exposing resize and pivot targets on tiny artwork.
function mobileRotators(one){
  if(S.tool!=='select'||!one||one.o.skel||one.o.mirror||getLayer(one.lid)?.locked)return [];
  const o=one.o,b=localBounds(o);if(!b)return [];
  const m=matOf(o.t),cx=(b.x0+b.x1)/2,len=Math.hypot(m[2],m[3])||1;
  return [-1,1].map(sign=>{
    const [ax,ay]=w2s(...mapply(m,cx,sign<0?b.y0:b.y1));
    return {ax,ay,x:ax+sign*40*m[2]/len,y:ay+sign*40*m[3]/len,id:sign<0?'rot':'rotSouth'};
  });
}
const mobileSelectionDown=selDown;
selDown=(e,p)=>{
  const one=singleSel();
  const h=mobileRotators(one).find(q=>Math.hypot(q.x-p.sx,q.y-p.sy)<=22);
  if(!h)return mobileSelectionDown(e,p);
  S.drag={type:'rotate',h,start:p.w,started:false,lid:one.lid,id:one.id};
};
const mobileHandles=getHandles;
getHandles=o=>mobileHandles(o).filter(h=>!h.id.startsWith('rot'));
const mobileOverlay=drawOverlay;
drawOverlay=ctx=>{
  mobileOverlay(ctx);
  if(S.tool!=='select')return;
  for(const {ax,ay,x,y} of mobileRotators(singleSel())){
    ctx.save();ctx.translate(x,y);ctx.setLineDash([]);ctx.lineCap='round';ctx.lineJoin='round';
    ctx.beginPath();ctx.moveTo(ax-x,ay-y);ctx.lineTo(0,0);
    ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.stroke();ctx.strokeStyle=CSSV.accent;ctx.lineWidth=1.5;ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,14,0,2*Math.PI);ctx.fillStyle=CSSV.accent;ctx.fill();
    ctx.strokeStyle=CSSV.accentFg;ctx.lineWidth=2;ctx.stroke();
    ctx.beginPath();ctx.arc(0,0,7,.55,Math.PI*2-.45);ctx.lineTo(6,-8);ctx.moveTo(6,-3);ctx.lineTo(1,-3);ctx.stroke();ctx.restore();
  }
};

// Touch equivalent of the timeline's right-click reference command.
const desktopPinsUI=onionPinsUI;
onionPinsUI=function(){
  desktopPinsUI();
  const pop=$('#onionPop');
  if(!pop)return;
  const hint=pop.querySelector('#opPins .hint');
  if(hint)hint.textContent='Hold a frame in Timeline and choose Light as onion skin. Up to 10 references.';
  let btn=$('#mobilePinFrame');
  if(!btn){
    btn=document.createElement('button');
    btn.id='mobilePinFrame';btn.type='button';btn.className='btn primary';
    pop.querySelector('.op-t').after(btn);
    btn.onclick=()=>onionPinFrames(curLayer(),S.frame);
  }
  const {a,b}=onionRange(curLayer(),S.frame);
  const target=a===b?'Frame '+(a+1):'Frames '+(a+1)+'–'+(b+1);
  btn.textContent='Light as onion skin · '+target;
  btn.disabled=S.playing||REC.armed||!curLayer();
  $('#opOff').textContent=S.onion.on?'Turn off':'Turn on';
};

// Keep the layer tools independent of horizontal frame scrolling.
const layerCorner=timeline.querySelector('.tl-corner'), layerActions=document.createElement('div');
layerActions.id='layerActions';
timelineBar.after(layerActions);
for(const id of ['lUp','lDown','lAdd','lDup','lMask','lVisAll','lLockAll','lDel'])
  layerActions.appendChild($('#'+id));
layerCorner.innerHTML='<button class="tbtn" id="layerExpand" aria-label="Expand layers">☰</button><button class="tbtn" id="layerRename">Rename</button><button class="tbtn" id="layerCollapse" aria-label="Collapse layers">×</button>';
function layerPanel(open){
  keyFocus=null;keyArrows.hidden=true;
  timeline.classList.toggle('layers-open',open);
  if(open)layerActions.scrollLeft=0;
  mobileSyncTail();
}
$('#layerExpand').onclick=()=>layerPanel(true);
$('#layerCollapse').onclick=()=>layerPanel(false);
$('#layerRename').onclick=()=>{
  const layer=curLayer();
  if(!layer)return;
  const body=openModal('Rename layer','<input type="text" aria-label="Layer name" maxlength="40" style="width:100%">',
    [{label:'Cancel'},{label:'Rename',primary:true,fn:()=>{
      const name=input.value.trim();
      if(name&&name!==layer.name){pushUndo();layer.name=name;buildLayerList();commit();}
    }}]);
  const input=body.querySelector('input');
  input.value=layer.name;input.focus();input.select();
  input.onkeydown=e=>{
    if(e.key==='Enter'&&!e.isComposing){e.preventDefault();e.stopPropagation();$('#mFoot .primary').click();}
  };
};
function mobileLayerRows(){
  const rows=$$('#tlLayers .lrow');
  rows.forEach((row,i)=>{
    const name=row.querySelector('.lname')?.textContent;
    if(name==null||row.querySelector('.layer-short'))return;
    const b=document.createElement('button');
    b.type='button';b.className='layer-short';
    b.textContent=/^Layer \d+$/.test(name)?name.split(' ')[1]:Array.from(name.trim())[0]||String(rows.length-i);
    b.setAttribute('aria-label','Open layer '+name);
    b.style.borderColor=row.querySelector('.sw').style.backgroundColor;
    b.onclick=()=>{selectLayer(row.dataset.id);layerPanel(true);};
    row.appendChild(b);
  });
  const i=rows.findIndex(r=>r.classList.contains('cur'));
  $('#lUp').disabled=i<=0;
  $('#lDown').disabled=i<0||i===rows.length-1;
}
new MutationObserver(mobileLayerRows).observe($('#tlLayers'),{childList:true,subtree:true,attributes:true,attributeFilter:['class']});
mobileLayerRows();

// Route the touch shortcut through the editor's existing Escape handlers.
const mobileEsc=mobileButton('mobileEsc','Esc',()=>{
  document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true}));
},$('#stagewrap'));
mobileEsc.title='Cancel current action';
const attachmentToggle=$('#attachPoint');
new MutationObserver(()=>{
  const picking=attachmentToggle.getAttribute('aria-pressed')==='true';
  mobileEsc.classList.toggle('picking',picking);
  if(picking)toast('Tap a highlighted node or tap Esc to cancel.');
}).observe(attachmentToggle,{attributes:true,attributeFilter:['aria-pressed']});
const objectAttach=mobileButton('mobileAttach','⊕ Attachment Point',()=>{
  mobileClosePanel();setTool('select');attachmentToggle.click();
},$('#pane-obj'));
objectAttach.className='btn';
$('#across').after(objectAttach);
