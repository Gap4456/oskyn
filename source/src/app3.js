const tlC = $('#tlCells'), tlR = $('#tlRuler'), tctx = tlC.getContext('2d'), rctx = tlR.getContext('2d');
const tlScroll = $('#tlScroll');
const MONO = '10.5px "IBM Plex Mono", ui-monospace, Menlo, monospace';

/* ---------- frame & layer navigation ---------- */
function setFrame(f) {
  f = clamp(f, 0, S.doc.frames - 1);
  if (f === S.frame) return;
  S.frame = f; pruneSel();
  invalidate(); updateTime(); if (!S.playing) refreshProps();
  keepPlayheadVisible();
}
function updateTime() {
  const d = S.doc;
  $('#tcode').innerHTML = 'Frame <b>' + fnum(S.frame) + '</b> / ' + d.frames + ' &middot; ' + (S.frame / d.fps).toFixed(2) + 's &middot; ' + d.fps + ' fps';
  $('#hFrame').textContent = 'Frame ' + fnum(S.frame) + ' / ' + d.frames;
}
function keepPlayheadVisible(reserve = 0) {
  const lw = $('#tlLayers').offsetWidth, x = lw + S.frame * CW;
  if (x - tlScroll.scrollLeft < lw + 8) tlScroll.scrollLeft = Math.max(0, x - lw - 8);
  else if (x + CW * (1 + reserve) > tlScroll.scrollLeft + tlScroll.clientWidth) tlScroll.scrollLeft = x + CW * (1 + reserve) - tlScroll.clientWidth + 8;
}
// Timeline layer selection is separate from stage objects and frame ranges.
let pickedLayers=new Set(),layerAnchor=null;
function paintLayerPick(){
  for(const row of $$('#tlLayers .lrow')){
    row.classList.toggle('picked',pickedLayers.size>1&&pickedLayers.has(getLayer(row.dataset.id)));
  }
}
function pickLayerRow(l,e){
  const ls=layers(),toggle=e.ctrlKey||e.metaKey;
  const anchor=ls.includes(layerAnchor)?layerAnchor:curLayer();
  if(!pickedLayers.size&&anchor)pickedLayers.add(anchor);
  if(e.shiftKey&&anchor){
    const a=ls.indexOf(anchor),b=ls.indexOf(l);
    if(!toggle)pickedLayers.clear();
    for(const item of ls.slice(Math.min(a,b),Math.max(a,b)+1))pickedLayers.add(item);
    layerAnchor=anchor;
  }else{
    if(!toggle)pickedLayers.clear();
    if(toggle&&pickedLayers.has(l)&&pickedLayers.size>1)pickedLayers.delete(l);
    else pickedLayers.add(l);
    layerAnchor=l;
  }
  S.fsel=null;
  selectLayer((pickedLayers.has(l)?l:[...pickedLayers].at(-1)).id,false,true);
  paintLayerPick();
}
function packLayerDialog(chosen){
  const doc=S.doc,ls=layers(),top=ls.indexOf(chosen.at(-1)),selected=new Set(chosen);
  if(S.playing||REC.armed)return toast('Stop playback and recording first.');
  for(let i=0;i<ls.length-1;i++){
    if(ls[i].masked&&selected.has(ls[i])!==selected.has(ls[i+1]))
      return toast('Select the mask and all its masked layers together.');
  }
  const owners=new Map();
  for(const l of ls)for(const k of l.kfs)for(const o of k.objs)owners.set(o.id,l);
  for(const l of ls)for(const k of l.kfs)for(const o of k.objs){
    if(o.followNode&&selected.has(l)!==selected.has(getLayer(o.followNode.layer)))
      return toast('Include the follower and its target layer together.');
    for(const link of [o.bind,o.sbind,...(o.nodePins||[])]){
      if(link&&owners.has(link.to)&&selected.has(l)!==selected.has(owners.get(link.to)))
        return toast('Include the linked rig and artwork layers together.');
    }
  }
  const gaps=top-ls.indexOf(chosen[0])+1!==chosen.length;
  const body=openModal('Convert to animated symbol',
    '<label>Symbol name <input id="packName" maxlength="80" style="width:100%"></label>'+
    '<p>'+chosen.length+' layers · '+doc.frames+' frames · One key on frame 1</p>'+
    (gaps?'<p>Separate layers will be combined at the frontmost selected layer. This can change stacking order.</p>':'')+
    (chosen.some(l=>l.kfs.some(k=>k.script||k.sound))?'<p>Frame scripts and sounds move inside the symbol. Check playback after conversion.</p>':'')+
    '<label>Playback <select id="packMode"><option value="loop">Loop</option><option value="once">Play once</option><option value="single">Single frame</option></select></label>'+
    '<p id="packError" role="alert"></p>',
    [{label:'Cancel'},{label:'Convert',primary:true,keep:true,fn:()=>{
      const name=input.value.trim();
      if(!name||name in doc.lib){$('#packError').textContent='Enter a unique symbol name.';return;}
      if(doc!==S.doc||ls!==layers()||chosen.some(l=>!ls.includes(l)))return closeModal();
      const clip={id:uid(),kind:'clip',sym:name,mc:false,mode:$('#packMode').value,first:0,pv:[0,0],op:1,t:C.newT()};
      const outer=C.mkLayer(name);outer.kfs[0].objs=[clip];
      pushUndo();
      doc.lib[name]={frames:doc.frames,layers:chosen};
      // Preserve local coordinates, including motion paths, rigs and pivots.
      ls.splice(top,1,outer);
      for(let i=top-1;i>=0;i--)if(selected.has(ls[i]))ls.splice(i,1);
      pickedLayers.clear();layerAnchor=null;S.layerId=outer.id;S.fsel=null;
      S.sel=[{lid:outer.id,id:clip.id}];S.nodeSel=null;S.multiNodeRefs=[];
      closeModal();refreshAll();renderLibrary(true);
      toast('Created '+name+'. Double-click the symbol to edit its layers.');
    }}]);
  const input=body.querySelector('#packName'),base=chosen.length===1?chosen[0].name:'Animation';
  let name=base,n=2;
  while(name in doc.lib)name=base+' '+n++;
  input.value=name;input.focus();input.select();
}
function selectLayer(id, fromStage, keepPick) {
  if(!keepPick&&pickedLayers.size){pickedLayers.clear();layerAnchor=null;paintLayerPick();}
  if(!fromStage&&S.tool==='camera')setTool('select');
  if (S.layerId !== id) {
    S.layerId = id;
    $$('.lrow').forEach((r) => r.classList.toggle('cur', r.dataset.id === id));
    if (!fromStage) { S.sel = S.sel.filter((s) => s.lid === id); S.nodeSel = null; }
  }
  refreshProps(); invalidate();
}
const EYE = '<svg viewBox="0 0 16 16"><path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z"/><circle cx="8" cy="8" r="2"/></svg>';
const EYE_OFF = '<svg viewBox="0 0 16 16"><path d="M1.5 8S4 3.5 8 3.5 14.5 8 14.5 8 12 12.5 8 12.5 1.5 8 1.5 8z" opacity=".35"/><path d="M3 13L13 3"/></svg>';
const LOCK = '<svg viewBox="0 0 16 16"><rect x="3.5" y="7" width="9" height="6.5" rx="1.2"/><path d="M5.5 7V5a2.5 2.5 0 015 0v2"/></svg>';
const UNLOCK = '<svg viewBox="0 0 16 16"><rect x="3.5" y="7" width="9" height="6.5" rx="1.2" opacity=".35"/><path d="M5.5 7V5a2.5 2.5 0 014.7-1.2" opacity=".6"/></svg>';
// Global controls apply one uniform state to every layer in the current timeline.
function refreshAllLayerButtons() {
  const ls = layers();
  const allVisible = ls.every(l => l.visible !== false);
  const allLocked = ls.length > 0 && ls.every(l => !!l.locked);
  const vis = $('#lVisAll'), lock = $('#lLockAll');
  if (vis) { vis.innerHTML = allVisible ? EYE : EYE_OFF; vis.title = allVisible ? 'Hide all layers' : 'Show all layers'; vis.setAttribute('aria-pressed', String(!allVisible)); }
  if (lock) { lock.innerHTML = allLocked ? LOCK : UNLOCK; lock.title = allLocked ? 'Unlock all layers' : 'Lock all layers'; lock.setAttribute('aria-pressed', String(allLocked)); }
}
function setAllLayerVisibility() {
  const ls = layers(); if (!ls.length) return;
  const show = !ls.every(l => l.visible !== false);
  pushUndo(); ls.forEach(l => { l.visible = show; });
  if (!show) pruneSel();
  buildLayerList(); commit();
}
function setAllLayerLocks() {
  const ls = layers(); if (!ls.length) return;
  const lock = !ls.every(l => !!l.locked);
  pushUndo(); ls.forEach(l => { l.locked = lock; });
  if (lock) pruneSel();
  buildLayerList(); commit();
}
$('#lVisAll').addEventListener('click', setAllLayerVisibility);
$('#lLockAll').addEventListener('click', setAllLayerLocks);
function buildLayerList() {
  const box = $('#tlLayers');
  box.textContent = '';
  const ls = layers();
  if(!pickedLayers.has(curLayer())||[...pickedLayers].some(l=>!ls.includes(l))){pickedLayers.clear();layerAnchor=null;}
  for (let i = ls.length - 1; i >= 0; i--) {
    const l = ls[i];
    const row = document.createElement('div');
    row.className = 'lrow' + (l.id === S.layerId ? ' cur' : '') + (l.mask ? ' mask' : '') + (l.masked ? ' masked' : '');
    row.dataset.id = l.id;
    row.innerHTML = '<span class="sw"></span><span class="lname"></span><button class="ib vis" title="Show / hide layer" aria-label="Toggle visibility"></button><button class="ib lck" title="Lock / unlock layer" aria-label="Toggle lock"></button>';
    row.querySelector('.sw').style.background = 'hsl(' + ((i * 67 + 215) % 360) + ' 62% 56%)';
    const nm = row.querySelector('.lname');
    nm.textContent = l.name; nm.title = l.mask ? 'Mask layer: its shapes reveal the masked layers below' : l.masked ? 'Masked by the layer above' : '';
    const vis = row.querySelector('.vis'), lck = row.querySelector('.lck');
    vis.innerHTML = l.visible ? EYE : EYE_OFF; vis.classList.toggle('on', l.visible);
    lck.innerHTML = l.locked ? LOCK : UNLOCK; lck.classList.toggle('on', l.locked);
    row.title='Ctrl-click to toggle · Shift-click for a range · Right-click to convert to symbol';
    row.addEventListener('pointerdown',e=>{
      if(e.button!==0||e.target.closest('button,input'))return;
      pickLayerRow(l,e);
    });
    row.addEventListener('contextmenu',e=>{
      if(e.target.closest('button,input'))return;
      e.preventDefault();
      if(!pickedLayers.has(l))pickLayerRow(l,{});
      const chosen=layers().filter(item=>pickedLayers.has(item));
      showMenu(null,[{label:chosen.length===1?'Convert layer to symbol':'Convert '+chosen.length+' layers to symbol',fn:()=>packLayerDialog(chosen)}],{x:e.clientX,y:e.clientY});
    });
    vis.addEventListener('click', () => { pushUndo(); l.visible = !l.visible; if (!l.visible) pruneSel(); buildLayerList(); commit(); });
    lck.addEventListener('click', () => { pushUndo(); l.locked = !l.locked; buildLayerList(); commit(); });
    nm.addEventListener('dblclick', () => renameLayer(l, nm));
    box.appendChild(row);
  }
  paintLayerPick();
  refreshAllLayerButtons();
}
function renameLayer(l, el) {
  const inp = document.createElement('input');
  inp.type = 'text'; inp.value = l.name; inp.setAttribute('aria-label', 'Layer name');
  el.replaceWith(inp); inp.focus(); inp.select();
  let done = false;
  const fin = (ok) => {
    if (done) return; done = true;
    const v = inp.value.trim();
    if (ok && v && v !== l.name) { pushUndo(); l.name = v.slice(0, 40); }
    buildLayerList(); commit();
  };
  inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') fin(true); else if (e.key === 'Escape') fin(false); e.stopPropagation(); });
  inp.addEventListener('blur', () => fin(true));
}
function toggleMask() {
  const ls = layers(), l = curLayer(), i = ls.indexOf(l);
  pushUndo();
  if (l.mask) {
    delete l.mask;
    for (let j = i - 1; j >= 0 && ls[j].masked; j--) delete ls[j].masked;
    toast('Mask removed.');
  } else if (l.masked) { delete l.masked; toast('Layer is no longer masked.'); }
  else if (i + 1 < ls.length && (ls[i + 1].mask || ls[i + 1].masked)) { l.masked = true; toast('Layer is now masked by the layer above.'); }
  else {
    l.mask = true;
    if (i > 0 && !ls[i - 1].mask) { ls[i - 1].masked = true; toast('“' + l.name + '” is now a mask. The layer below it is masked.'); }
    else toast('“' + l.name + '” is now a mask. Select a layer below it and press Mask again to add it.');
  }
  refreshAll();
}
function layerOp(op) {
  const ls = layers(), l = curLayer(), i = ls.indexOf(l);
  pushUndo();
  if (op === 'add') {
    let n = ls.length + 1; while (ls.some((x) => x.name === 'Layer ' + n)) n++;
    const nl = C.mkLayer('Layer ' + n); ls.splice(i + 1, 0, nl); S.layerId = nl.id;
  } else if (op === 'dup') {
    const c = clone(l); c.id = uid(); c.name = l.name + ' copy';
    const rigIds=new Map();for(const k of c.kfs)for(const o of k.objs)if(o.skel&&!rigIds.has(o.id))rigIds.set(o.id,uid());
    for(const k of c.kfs)for(const o of k.objs){if(o.skel)o.id=rigIds.get(o.id);for(const b of o.nodePins||[])if(rigIds.has(b.to))b.to=rigIds.get(b.to);if(o.sbind&&rigIds.has(o.sbind.to))o.sbind.to=rigIds.get(o.sbind.to);if(o.skin&&rigIds.has(o.skin.to))o.skin.to=rigIds.get(o.skin.to);}
    ls.splice(i + 1, 0, c); S.layerId = c.id;
  } else if (op === 'up') { if (i >= ls.length - 1) { H.stack.pop(); return; } [ls[i], ls[i + 1]] = [ls[i + 1], ls[i]]; }
  else if (op === 'down') { if (i <= 0) { H.stack.pop(); return; } [ls[i], ls[i - 1]] = [ls[i - 1], ls[i]]; }
  else if (op === 'del') {
    if (ls.length < 2) { H.stack.pop(); toast('A document needs at least one layer.'); return; }
    ls.splice(i, 1); S.layerId = ls[Math.min(i, ls.length - 1)].id; pruneSel();
  }
  refreshAll();
}

/* ---------- frame range selection ---------- */
function fselInfo() {
  const r = S.fsel; if (!r) return null;
  const all = layers();
  const ls = r.all ? all.filter((l) => !l.locked) : all.filter((l) => l.id === r.lid && !l.locked);
  if (!ls.length) return null;
  return { a: Math.min(r.a, r.b), b: Math.min(Math.max(r.a, r.b), S.doc.frames - 1), layers: ls, all: r.all };
}

/* ---------- Paste Frames in Place: scene-to-symbol coordinates ---------- */
function frameSpaceMatrix() {
  let matrix = [1, 0, 0, 1, 0, 0]; // Main dokumenta koordinātu sākums
  for (const entry of S.edit) { // Katram iegultajam simbolam atrodam instanci vecāka laika skalā
    const matches = [];
    for (const layer of entry.layers) {
      if (layer.visible === false) continue;
      for (const obj of C.evalLayerObjs(layer, entry.frame)) {
        if (obj.kind === 'clip' && obj.sym === entry.sym) matches.push(obj);
      }
    }
    if (matches.length !== 1) return null; // Vairākas instances: nevar droši noteikt, kuru rediģējam
    const clip = matches[0];
    const pivot = clip.pv || [0, 0];
    const local = mmul(matOf(clip.t), [1, 0, 0, 1, -pivot[0], -pivot[1]]);
    matrix = mmul(matrix, local); // Simbola lokālās koordinātas -> Main
  }
  return matrix;
}
function rebasePastedKeyframe(kf, transform) {
  for (const obj of kf.objs || []) {
    C.setObjMatrix(obj, mmul(transform, matOf(obj.t))); // Core funkcija pieejama caur C // Viena transformācija visam kadram
  }
}

/* ---------- Copy Frames: kopē atlasītos kadrus ielīmēšanai ---------- */
let copiedFrames = null; // Glabā nokopēto kadru diapazonu tikai programmas atmiņā
function copySelectedFrames(layer, frame) {
  const selection = fselInfo(); // Nolasa Shift+klikšķis atlasīto diapazonu
  const useRange = selection && selection.layers.length === 1 && selection.layers[0].id === layer.id && frame >= selection.a && frame <= selection.b;
  const a = useRange ? selection.a : frame; // Ja diapazons nav atlasīts, kopē vienu kadru
  const b = useRange ? selection.b : frame; // Nosaka kopēšanas pēdējo kadru
  copiedFrames = {
    space: frameSpaceMatrix(), // Avota koordinātu sistēma attiecībā pret Main
    path: S.edit.map(e => e.sym), // Pārbaude kopēšanai tajā pašā simbolā
    count: b - a + 1, // Saglabā kopējamo kadru skaitu
    start: a, // Saglabā sākotnējo pozīciju turpmākai ielīmēšanas izstrādei
    keyframes: clone(layer.kfs.filter((kf) => kf.f >= a && kf.f <= b)), // Neatkarīgas Keyframe kopijas
    preceding: clone(layer.kfs.filter((kf) => kf.f <= a).at(-1) || null), // Saturs, ko manto parastie Frame
    startObjs: clone(C.evalLayerObjs(layer, a)) // Precīzs sākuma kadra izskats arī Tween vidū
  };
  toast('Copied ' + copiedFrames.count + ' frame(s). Ready to paste.'); // Apstiprina kopēšanu
}

/* ---------- Symbol cycle guard: prevent a symbol from containing itself ---------- */
function pasteWouldCreateSymbolCycle(source) {
  if (!S.edit.length) return false; // Galvenajā laika skalā nav vecāksimbola
  const target = S.edit[S.edit.length - 1].sym; // Pašlaik rediģētais simbols
  const lib = S.doc.lib || {}; // Simbolu bibliotēka
  const visited = new Set(); // Neapmeklē vienu simbolu bezgalīgi
  function reachesTarget(name) {
    if (name === target) return true; // Tieša vai netieša atsauce uz sevi
    if (visited.has(name)) return false; // Šī atzara simbols jau pārbaudīts
    visited.add(name);
    const def = lib[name]; // Iegūst iegultā simbola saturu
    if (!def || !def.layers) return false;
    for (const l of def.layers) for (const k of l.kfs || []) {
      for (const o of k.objs || []) if (containsCycle(o)) return true;
    }
    return false;
  }
  function containsCycle(o) {
    if (!o || typeof o !== 'object') return false;
    if (o.kind === 'clip' && o.sym && reachesTarget(o.sym)) return true;
    for (const child of o.children || []) if (containsCycle(child)) return true;
    for (const child of o.mask || []) if (containsCycle(child)) return true;
    return false;
  }
  for (const k of source.keyframes || []) for (const o of k.objs || []) if (containsCycle(o)) return true;
  for (const o of source.startObjs || []) if (containsCycle(o)) return true;
  if (source.preceding) for (const o of source.preceding.objs || []) if (containsCycle(o)) return true;
  return false;
}

/* ---------- Paste Frames: pārraksta kadru diapazonu bez nobīdes ---------- */
function pasteSelectedFrames(layer, start) {
  if (!copiedFrames) { protest('Vispirms izmanto Copy Frames.'); return; } // Bez kopijas nav ko ielīmēt
  if (!layer || layer.locked) { protest('Slānis nav pieejams ielīmēšanai.'); return; } // Aizsargā bloķētu slāni
  if (pasteWouldCreateSymbolCycle(copiedFrames)) { protest('Paste blocked: a symbol cannot contain itself. Copy frames from inside the symbol instead.'); return; } // Novērš bezgalīgu simbolu rekursiju
  const end = start + copiedFrames.count - 1; // Pēdējais pārrakstāmais kadrs
  if (end >= 900) { protest('Paste Frames: maksimālais projekta garums ir 900 kadri.'); return; } // Dokumenta drošības limits
  const after = end + 1; // Pirmais kadrs, kuru nedrīkst mainīt
  const oldAfter = after < S.doc.frames ? clone(C.kfAt(layer, after) || C.kfFor(layer, after)) : null; // Saglabā nākamā posma stāvokli
  const oldAfterObjs = after < S.doc.frames ? clone(C.evalLayerObjs(layer, after)) : null; // Saglabā redzamo saturu pēc ielīmēšanas
  const originalBoundary = after < S.doc.frames ? clone(C.kfAt(layer, after)) : null; // Vai aiz diapazona jau ir Keyframe?
  const source = copiedFrames; // Izmanto iepriekš saglabāto neatkarīgo kopiju
  const targetSpace = frameSpaceMatrix(); // Mērķa koordinātu sistēma
  const sameSpace = JSON.stringify(source.path) === JSON.stringify(S.edit.map(e => e.sym));
  if (!sameSpace && (!source.space || !targetSpace)) {
    protest('Paste in Place: ambiguous symbol instance. Paste within the same symbol or use a unique instance.');
    return; // Nesabojā kadrus ar minētu nobīdi
  }
  const placement = sameSpace ? null : mmul(minv(targetSpace), source.space); // Avots -> Main -> mērķis
  if (after < S.doc.frames && !originalBoundary && oldAfter.tween !== 'none') { protest('Paste Frames: robežu šķērso Tween. Vispirms izveido Keyframe aiz ielīmēšanas diapazona.'); return; } // Nepārveido ārējo Tween
  const first = clone(source.keyframes.find(k => k.f === source.start) || source.preceding); // Iegūst sākuma kadra saturu
  if (!first) { toast('Copy Frames: trūkst sākuma kadra datu.'); return; } // Drošības pārbaude
  pushUndo(); // Viena Undo darbība visam ielīmējumam
  if (end >= S.doc.frames) S.doc.frames = end + 1; // Pagarina laika skalu, nepārbīdot citus kadrus
  const inserted = source.keyframes.filter(k => k.f > source.start).map(k => {
    const c = clone(k); c.f = start + (k.f - source.start); return c; // Saglabā relatīvo kadru attālumu
  });
  first.f = start; // Izveido atslēgkadru ielīmēšanas sākumā
  if (!source.keyframes.some(k => k.f === source.start)) { first.objs = clone(source.startObjs); first.tween = 'none'; } // Parastā Frame saturu nofiksē tieši kopēšanas brīdī
  if (placement) { // Pārrēķina tikai kopijas, oriģinālie kadri paliek neskarti
    rebasePastedKeyframe(first, placement);
    for (const k of inserted) rebasePastedKeyframe(k, placement);
  }
  layer.kfs = layer.kfs.filter(k => k.f < start || k.f > end); // Izņem tikai pārrakstāmos Keyframe
  layer.kfs.push(first, ...inserted); // Ieliek nokopētos Keyframe
  layer.kfs.sort((a,b) => a.f - b.f); // Atjauno hronoloģisku secību
  const last = layer.kfs.filter(k => k.f <= end).at(-1); // Pēdējais ielīmētā posma Keyframe
  if (last) last.tween = 'none'; // Neļauj kopētam Tween pāriet ārpus ielīmētā diapazona
  if (after < S.doc.frames && !originalBoundary) {
    const boundary = clone(oldAfter); // Saglabā iepriekšējā turpinājuma parametrus
    boundary.f = after; boundary.objs = oldAfterObjs; boundary.tween = oldAfter.tween || 'none'; // Atjauno saturu
    layer.kfs.push(boundary); // Izveido aizsargājošu Keyframe aiz ielīmējuma
    layer.kfs.sort((a,b) => a.f - b.f); // Atjauno secību
  }
  S.fsel = null; // Notīra iepriekšējo diapazona atlasi
  S.frame = start; // Pārvieto kursoru uz ielīmēšanas sākumu
  pruneSel(); refreshAll(); // Atjauno redaktora attēlu un vēsturi
  toast('Pasted ' + source.count + ' frame(s) in place.'); // Paziņo rezultātu
}

/* ---------- Clear Selected Frames: iztukšo diapazonu bez kadru pārbīdes ---------- */
function clearSelectedFrames(layer, frame) {
  if (!layer || layer.locked) { protest('Layer is locked.'); return; } // Bloķētu slāni nemaina
  const selection = fselInfo(); // Nolasa atlasītos kadrus
  const useRange = selection && selection.layers.length === 1 && selection.layers[0].id === layer.id && frame >= selection.a && frame <= selection.b;
  const a = useRange ? selection.a : frame; // Sākuma kadrs
  const b = useRange ? selection.b : frame; // Beigu kadrs
  const after = b + 1; // Pirmais kadrs aiz dzēšamā posma
  const oldAfterKey = after < S.doc.frames ? C.kfAt(layer, after) : null; // Vai jau ir robežkadrs?
  const oldAfterState = after < S.doc.frames ? clone(C.evalLayerObjs(layer, after)) : null; // Saglabā turpinājuma attēlu
  const oldAfterSource = after < S.doc.frames ? C.kfFor(layer, after) : null; // Saglabā turpinājuma parametrus
  if (after < S.doc.frames && !oldAfterKey && oldAfterSource && oldAfterSource.tween !== 'none') {
    protest('Clear Frames: tween crosses the end. Add a keyframe after the selection first.'); // Neizmaina Tween ārpus atlases
    return;
  }
  pushUndo(); // Visa darbība atsaucama ar Ctrl+Z
  layer.kfs = layer.kfs.filter(k => k.f < a || k.f > b); // Izņem atlasītos atslēgkadrus
  if (a === 0) {
    const base = { f: 0, objs: [], tween: 'none', ease: {} }; // Pirmajam kadram jāpaliek
    layer.kfs.push(base);
  } else {
    layer.kfs.push({ f: a, objs: [], tween: 'none', ease: {} }); // Tukšs sākuma atslēgkadrs
  }
  if (after < S.doc.frames && !oldAfterKey) {
    const boundary = clone(oldAfterSource); // Atjauno turpinājumu aiz atlases
    boundary.f = after; boundary.objs = oldAfterState;
    layer.kfs.push(boundary);
  }
  layer.kfs.sort((x, y) => x.f - y.f); // Pareiza kadru secība
  S.fsel = null; S.frame = a; // Notīra atlasi un pāriet uz sākumu
  pruneSel(); refreshAll(); // Atjauno skatu
  toast('Cleared ' + (b - a + 1) + ' frame(s).'); // Rezultāts
}

/* Remove the selected time span; the following pose becomes its new boundary. */
function removeSelectedFrames(layer, frame) {
  const range=fselInfo(),useRange=range&&range.layers.includes(layer)&&frame>=range.a&&frame<=range.b;
  const selected=useRange?range.layers:[layer];
  if(!layer||selected.some(l=>!l||l.locked)){protest('Layer is locked.');return;}
  const a=useRange?range.a:frame,b=useRange?range.b:frame,count=b-a+1,after=b+1,oldFrames=S.doc.frames;
  const boundaries=new Map(selected.map(l=>[l,after<oldFrames?{...clone(C.kfFor(l,after)),f:a,objs:clone(C.evalLayerObjs(l,after))}:null]));
  pushUndo();
  for(const l of selected){
    l.kfs=l.kfs.filter(k=>k.f<a||k.f>b);
    for(const k of l.kfs)if(k.f>=after)k.f-=count;
    const boundary=boundaries.get(l);
    if(boundary&&!C.kfAt(l,a))l.kfs.push(boundary);
    if(!C.kfAt(l,0))l.kfs.push(C.mkKf(0));
    C.sortKfs(l);
  }
  const all=Array.from(new Set([...S.doc.layers,...layers()]));
  S.doc.frames=Math.max(1,oldFrames-count,...all.flatMap(l=>l.kfs.map(k=>k.f+1)));
  S.fsel=null;S.frame=clamp(a,0,S.doc.frames-1);pruneSel();markDirty();refreshAll();
  toast('Removed '+count+' frame(s).');
}

/* ---------- Cut Selected Frames: copy, then clear without shifting later frames ---------- */
function cutSelectedFrames(layer, frame) {
  if (!layer || layer.locked) { protest('Layer is locked.'); return; }
  const selection = fselInfo();
  const useRange = selection && selection.layers.length === 1 && selection.layers[0].id === layer.id && frame >= selection.a && frame <= selection.b;
  const b = useRange ? selection.b : frame;
  const after = b + 1;
  // Validate before copying: a crossing Tween cannot be cleared without altering following frames.
  const boundary = after < S.doc.frames ? C.kfAt(layer, after) : null;
  const source = after < S.doc.frames ? C.kfFor(layer, after) : null;
  if (after < S.doc.frames && !boundary && source && source.tween !== 'none') {
    toast('Cut Frames: tween crosses the end. Add a keyframe after the selection first.');
    return;
  }
  copySelectedFrames(layer, frame); // Preserve full selected frame data in clipboard.
  clearSelectedFrames(layer, frame); // Existing clear operation has one Undo and never shifts frames.
}

let frameKeyUndo=null;
window.addEventListener('keyup',e=>{if(e.key==='F5')frameKeyUndo=null;});
window.addEventListener('blur',()=>{frameKeyUndo=null;});
/* ---------- frame actions ---------- */
// Protect edits on a held exposure. Explicit key creation, interpolated
// frames and Record keep their own insertion rules.
const editExposure=C.ensureEditable;
C.ensureEditable=function(layer,f){
  const k=editExposure(layer,f);
  if(k.f>=f||k.tween!=='none'||!k.objs.length||f!==S.frame||REC.armed||
     layer.locked||!layers().includes(layer))return k;
  // Only an edit on the same held exposure confirms its earlier pose.
  if(k.pendingFrom!=null)delete k.pendingFrom;
  const draft=C.mkKf(f,clone(k.objs));
  draft.pendingFrom=k.f;
  layer.kfs.splice(layer.kfs.indexOf(k)+1,0,draft);
  return draft;
};
function priorTransition(l,key){
  const i=l.kfs.indexOf(key);
  if(i<2||l.kfs[i-1].f!==key.pendingFrom||l.kfs[i-1].pendingFrom!=null)return 'key';
  const type=l.kfs[i-2].tween;
  return type==='motion'||type==='shape'?type:'key';
}
// A held confirmation key must not fall through to Delete, Play or Text.
let pendingShortcutCode=null;
window.addEventListener('keyup',e=>{if(e.code===pendingShortcutCode)pendingShortcutCode=null;});
window.addEventListener('blur',()=>{pendingShortcutCode=null;});
function timelineShortcut(e){
  if(e.repeat&&pendingShortcutCode&&pendingShortcutCode===e.code){e.preventDefault();return true;}
  const k=e.key,mod=e.ctrlKey||e.metaKey;
  const step=e.code==='Comma'||k===','||k==='<'?-1:e.code==='Period'||k==='.'||k==='>'?1:0;
  const layerStep=k==='PageUp'?1:k==='PageDown'?-1:0;
  const l=curLayer();
  if(!l||e.defaultPrevented||e.isComposing||e.target.isContentEditable||S.drag||S.draw||S.pen||
     $('#prev').classList.contains('on')||$('#ced').classList.contains('on'))return false;
  if(step||layerStep){
    e.preventDefault();
    if(S.playing)stopPlay();
    editGesture=false;
    if(layerStep){
      const ls=layers(),next=ls[ls.indexOf(l)+layerStep];
      if(next){
        selectLayer(next.id);
        $('#tlLayers .lrow.cur')?.scrollIntoView({block:'nearest',inline:'nearest'});
      }
    }else if(e.altKey)setFrame(step<0?0:S.doc.frames-1);
    else if(mod){
      const target=step<0?l.kfs.findLast(q=>q.f<S.frame):l.kfs.find(q=>q.f>S.frame);
      if(target)setFrame(target.f);
    }else setFrame(S.frame+step*(e.shiftKey?10:1));
    return true;
  }
  if(e.altKey||S.playing||S.tool==='camera'||REC.armed)return false;
  const action=k==='Enter'&&!e.shiftKey?'accept':!mod&&k.toLowerCase()==='t'?'tween':
    !mod&&!e.shiftKey&&k==='Backspace'?'discard':null;
  if(!action)return false;
  const key=C.kfAt(l,S.frame);
  if(key?.pendingFrom==null)return false;
  e.preventDefault();
  pendingShortcutCode=e.code;
  if(e.repeat||l.locked)return true;
  editGesture=false;
  if(action==='discard'){
    if(key.sound||key.script||key.scene){toast('Keep this key to preserve frame data.');return true;}
    pushUndo();l.kfs.splice(l.kfs.indexOf(key),1);pruneSel();commit();refreshAll();
  }else if(action==='tween')frameAction(e.shiftKey?'shape':'motion');
  else frameAction(mod?priorTransition(l,key):'key');
  return true;
}
function pendingChoice(l,f){
  if(!l||l.locked||REC.armed)return null;
  const exact=C.kfAt(l,f);
  if(exact?.pendingFrom!=null)return {key:exact};
  const pending=l.kfs.filter(k=>k.pendingFrom!=null);
  const key=pending.find(k=>k.f===S.frame)||(pending.length===1?pending[0]:null);
  if(!key)return null;
  const prev=l.kfs[l.kfs.indexOf(key)-1];
  if(!prev||prev.f!==key.pendingFrom||prev.pendingFrom!=null||prev.tween!=='none'||key.tween!=='none'||key.sound||key.script||key.scene)return null;
  return {key,prev};
}
function resolvePending(l,f){
  const choice=pendingChoice(l,f);if(!choice)return;
  const {key,prev}=choice;
  // Undo should return directly to the draft even after a timeline jump.
  const frame=S.frame,lid=S.layerId;
  S.frame=key.f;S.layerId=l.id;pushUndo();S.frame=frame;S.layerId=lid;
  if(prev){
    prev.objs=key.objs;l.kfs.splice(l.kfs.indexOf(key),1);
    toast('Applied to frame '+(prev.f+1)+' · Undo to restore ?');
  }else delete key.pendingFrom;
  pruneSel();commit();refreshAll();
}
function frameAction(kind, continueFrameUndo = false) {
  if(S.tool==='camera'&&!S.edit.length&&S.doc.camera&&!['key','clearkey'].includes(kind))return protest('Camera tween is automatic. Select a drawing layer to edit its frames.');
  if(S.tool==='camera'&&!S.edit.length&&S.doc.camera&&['key','clearkey'].includes(kind))return cameraKey(kind==='clearkey');
  const l = curLayer(), f = S.frame, d = S.doc;
  if (!l) return;
  if(kind==='rmframe'){removeSelectedFrames(l,f);return;}
  if(!continueFrameUndo)pushUndo();
  const draft=C.kfAt(l,f);
  if(draft?.pendingFrom!=null&&['key','motion','shape'].includes(kind)){
    const prev=l.kfs[l.kfs.indexOf(draft)-1];
    if(kind!=='key'&&prev){
      C.setTweenAt(d,l,prev.f,kind);
      if(kind==='shape'&&C.shapeTweenIssues(l,prev.f))toast('Shape tween: check matching paths.');
    }
    delete draft.pendingFrom;commit();refreshAll();return;
  }
  let fail = '';
  switch (kind) {
    case 'frame':
		C.insertFrames(l, f, 1, d); // Ievieto vienu kadru aiz pašreizējā
		S.frame = f + 1;             // Pārvieto sarkano kursoru uz nākamo kadru
	break;                       // Beidz šo switch atzaru
    case 'key': if (C.kfAt(l, f)) { if (f + 1 >= d.frames) { C.insertFrames(l, f, 1, d); C.insertKeyframe(l, f + 1, false); S.frame = f + 1; } else if (C.kfAt(l, f + 1)) fail = 'Cannot insert keyframe: next frame is occupied by a Keyframe or Blank Keyframe.'; else { C.insertKeyframe(l, f + 1, false); S.frame = f + 1; } } else { C.insertKeyframe(l, f, false); } break;
    case 'blank': if (C.kfAt(l, f)) { if (f + 1 >= d.frames) { C.insertFrames(l, f, 1, d); C.insertKeyframe(l, f + 1, true); S.frame = f + 1; S.sel = S.sel.filter((s) => s.lid !== l.id); } else if (C.kfAt(l, f + 1)) fail = 'Cannot insert blank keyframe: next frame is occupied by a Keyframe or Blank Keyframe.'; else { C.insertKeyframe(l, f + 1, true); S.frame = f + 1; S.sel = S.sel.filter((s) => s.lid !== l.id); } } else { C.insertKeyframe(l, f, true); S.sel = S.sel.filter((s) => s.lid !== l.id); } break;
    case 'clearkey': if (!C.clearKeyframe(l, f)) fail = 'Select a keyframe (other than the first) to clear.'; break;
    case 'motion': case 'shape': {
      const r = C.setTweenAt(d, l, f, kind);
      if (!r.ok) fail = r.msg;
      else {
        const bad = kind === 'shape' ? C.shapeTweenIssues(l, f) : 0;
        if (bad) toast((r.msg ? r.msg + ' ' : '') + bad + (bad === 1 ? ' shape' : ' shapes') + ' here can’t morph smoothly (different number of parts, or open vs closed), so ' + (bad === 1 ? 'it' : 'they') + ' will switch at the end of the tween.');
        else if (r.msg) toast(r.msg);
      }
      break;
    }
    case 'notween': C.setTweenAt(d, l, f, 'none'); break;
    case 'reverse': {
      const r = fselInfo();
      if (!r) { fail = 'Shift+click a frame to select a range first (Shift+click the frame numbers to include every layer).'; break; }
      if (r.b <= r.a) { fail = 'Select at least two frames to reverse.'; break; }
      C.reverseFrames(r.layers, r.a, r.b, d); break;
    }
  }
  if (fail) { H.stack.pop(); updateHistoryButtons(); toast(fail); return; }
  pruneSel(); refreshAll();
  if(kind==='frame'){sizeTimeline();keepPlayheadVisible(3);}
}
$$('[data-fr]').forEach(b=>{
  if(b.dataset.fr!=='frame'){b.addEventListener('click',()=>frameAction(b.dataset.fr));return;}
  let timer=0,active=false,inserted=false,pointerClick=false;
  const insert=()=>{const l=curLayer();if(!active||!l||l.locked||S.doc.frames>=900){stop();return;}if(!inserted){pushUndo();inserted=true;}C.insertFrames(l,S.frame,1,S.doc);S.frame++;refreshAll();sizeTimeline();keepPlayheadVisible(3);timer=setTimeout(insert,33);};
  const stop=()=>{clearTimeout(timer);timer=0;active=false;};
  b.addEventListener('pointerdown',e=>{if(e.button!==0)return;e.preventDefault();b.setPointerCapture(e.pointerId);active=true;inserted=false;pointerClick=true;insert();clearTimeout(timer);if(active)timer=setTimeout(insert,500);});
  for(const event of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(event,stop);
  window.addEventListener('blur',stop);document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
  b.addEventListener('click',e=>{if(pointerClick){pointerClick=false;return;}if(e.detail===0)frameAction('frame');});
  b.addEventListener('keydown',()=>{pointerClick=false;});
});

/* ---------- timeline drawing ---------- */
function sizeTimeline() {
  const n = S.doc.frames, W = n * CW + CW * 4, Hc = layers().length * RH;
  const set = (c, w, h) => {
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    if (c.width !== pw || c.height !== ph) { c.width = pw; c.height = ph; c.style.width = w + 'px'; c.style.height = h + 'px'; }
  };
  set(tlC, W, Hc); set(tlR, W, RULER);
}
/* ---------- audio waveforms on the timeline ---------- */
const WAVE = new Map();
function getWave(name) {
  const s = (S.doc.sounds || {})[name];
  if (!s || !s.b64) return null;
  let w = WAVE.get(name);
  if (w && w.sig === s.b64.length) return w.state === 'ready' ? w : null;
  w = { sig: s.b64.length, state: 'pending' };
  WAVE.set(name, w);
  (async () => {
    try {
      const bin = atob(s.b64), u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      const AC = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const buf = await new AC(1, 1, 44100).decodeAudioData(u8.buffer);
      const per = Math.max(1, Math.floor(buf.sampleRate / 1000)), nb = Math.ceil(buf.length / per), pk = new Float32Array(nb);
      for (let c = 0; c < buf.numberOfChannels; c++) {
        const d = buf.getChannelData(c);
        for (let b = 0; b < nb; b++) {
          let m = 0;
          const e = Math.min(buf.length, (b + 1) * per);
          for (let i = b * per; i < e; i++) { const v = d[i] < 0 ? -d[i] : d[i]; if (v > m) m = v; }
          if (m > pk[b]) pk[b] = m;
        }
      }
      let mx = 0;
      for (let b = 0; b < nb; b++) if (pk[b] > mx) mx = pk[b];
      w.peaks = pk; w.dur = buf.duration; w.max = Math.max(mx, 0.05); w.state = 'ready';
    } catch (e) { w.state = 'fail'; }
    invalidate();
  })();
  return null;
}
function drawWaves(ctx, l, y, cy, n) {
  const pxms = CW * S.doc.fps / 1000, maxX = n * CW, amp = RH / 2 - 3;
  for (const k of l.kfs) {
    const sd = k.sound;
    if (!sd || sd.sync === 'stop') continue;
    const w = getWave(sd.name);
    if (!w) continue;
    const wpx = w.dur * 1000 * pxms, plays = sd.loop === -1 ? 999 : (sd.loop | 0) + 1;
    ctx.save();
    ctx.beginPath(); ctx.rect(0, y + 1, maxX, RH - 2); ctx.clip();
    ctx.fillStyle = CSSV.accent; ctx.globalAlpha = l.visible ? 0.6 : 0.28;
    for (let pl = 0; pl < plays; pl++) {
      const start = k.f * CW + pl * wpx;
      if (start >= maxX) break;
      const cols = Math.ceil(Math.min(wpx, maxX - start));
      for (let c = 0; c < cols; c++) {
        const b0 = Math.floor(c / pxms), b1 = Math.min(w.peaks.length, Math.max(b0 + 1, Math.ceil((c + 1) / pxms)));
        let m = 0;
        for (let b = b0; b < b1; b++) if (w.peaks[b] > m) m = w.peaks[b];
        const h = Math.max(0.6, m / w.max * amp);
        ctx.fillRect(start + c, cy - h, 1, h * 2);
      }
      ctx.globalAlpha *= 0.9; ctx.fillRect(start + wpx - 1, y + 3, 1, RH - 6); ctx.globalAlpha /= 0.9;
    }
    ctx.restore();
  }
}
// An independent track keeps camera keys out of drawing layer operations.
const camTrack=$('#camTrack');
function cameraKey(remove){
  if(S.edit.length||!S.doc.camera)return;
  const keys=S.doc.camera.keys||[];
  const exists=!S.frame||keys.some(k=>k.f===S.frame);
  if(remove){
    if(!S.frame||!exists)return;
    pushUndo();S.doc.camera.keys=keys.filter(k=>k.f!==S.frame);invalidate();
  } else if(!exists) cameraChange({});
}
$('#camSelect').onclick=()=>setTool('camera');
$('#camAdd').onclick=()=>{setTool('camera');cameraKey(false);};
$('#camRemove').onclick=()=>cameraKey(true);
function scrubCamera(e){
  setFrame(Math.floor((e.clientX-camTrack.getBoundingClientRect().left)/CW));
}
camTrack.onpointerdown=e=>{
  if(e.button!==0)return;
  if(S.playing)stopPlay();
  camTrack.setPointerCapture(e.pointerId);
  setTool('camera');scrubCamera(e);
};
camTrack.onpointermove=e=>{if(camTrack.hasPointerCapture(e.pointerId))scrubCamera(e);};
function drawCameraTrack(){
  const c=S.doc.camera;
  $('#camRow').hidden=camTrack.hidden=!c||!!S.edit.length;
  if(camTrack.hidden)return;
  $('#camSelect').setAttribute('aria-pressed',String(S.tool==='camera'));
  const keys=[0,...(c.keys||[]).map(k=>k.f).filter(f=>f<S.doc.frames)];
  $('#camAdd').disabled=keys.includes(S.frame);
  $('#camRemove').disabled=!S.frame||!keys.includes(S.frame);
  if(camTrack.width!==tlR.width||camTrack.height!==tlR.height){
    camTrack.width=tlR.width;camTrack.height=tlR.height;
    camTrack.style.width=tlR.style.width;camTrack.style.height=tlR.style.height;
  }
  const ctx=camTrack.getContext('2d'),mid=RULER/2;
  ctx.setTransform(dpr,0,0,dpr,0,0);
  ctx.fillStyle=CSSV.cell;ctx.fillRect(0,0,camTrack.width/dpr,RULER);
  ctx.fillStyle='#239e9644';ctx.fillRect(0,0,(keys.at(-1)+1)*CW,RULER);
  ctx.fillStyle=CSSV.line;
  for(let f=0;f<=S.doc.frames;f++)ctx.fillRect(f*CW,0,1,RULER);
  ctx.fillStyle='#df5739';ctx.fillRect(S.frame*CW+CW/2-1,0,2,RULER);
  for(const f of keys){
    ctx.save();ctx.translate((f+.5)*CW,mid);ctx.rotate(Math.PI/4);
    ctx.fillStyle=f===S.frame?'#df5739':'#087b77';ctx.fillRect(-4,-4,8,8);
    ctx.strokeStyle='#fff';ctx.strokeRect(-4,-4,8,8);ctx.restore();
  }
}
function drawTimeline() {
  if (!S.doc) return;
  sizeTimeline();drawCameraTrack();
  const d = S.doc, n = d.frames, ls = layers().slice().reverse(), W = n * CW + CW * 4, Hc = ls.length * RH;
  const ctx = tctx;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = CSSV.cell; ctx.fillRect(0, 0, W, Hc);
  // Yellow themes: the 24px canvas overhang must match the surrounding timeline panel.
  if (["cyberpunk", "acid"].includes(document.documentElement.dataset.theme)) {
    ctx.fillStyle = CSSV.panel; ctx.fillRect(n * CW, 0, W - n * CW, Hc);
  }
  for (let f = 4; f < n; f += 5) { ctx.fillStyle = CSSV.cell5; ctx.fillRect(f * CW, 0, CW, Hc); }
  ctx.strokeStyle = CSSV.line2; ctx.lineWidth = 1;
  ctx.beginPath();
  for (let f = 0; f <= n; f++) { const x = f * CW + 0.5; ctx.moveTo(x, 0); ctx.lineTo(x, Hc); }
  for (let r = 1; r <= ls.length; r++) { const y = r * RH - 0.5; ctx.moveTo(0, y); ctx.lineTo(n * CW, y); }
  ctx.stroke();
  ls.forEach((l, r) => {
    const y = r * RH, cy = y + RH / 2;
    ctx.save();
    if (!l.visible) ctx.globalAlpha = 0.45;
    for (let i = 0; i < l.kfs.length; i++) {
      const k = l.kfs[i], nx = l.kfs[i + 1], end = nx ? nx.f : n;
      if (k.f >= n) break;
      const x0 = k.f * CW, x1 = Math.min(end, n) * CW, has = k.objs.length > 0;
      if (has || k.tween !== 'none') {
        ctx.fillStyle = k.tween === 'motion' ? CSSV.motion : k.tween === 'shape' ? CSSV.shape : CSSV.held;
        ctx.fillRect(x0 + 1, y + 1, x1 - x0 - 1, RH - 2);
      }
      ctx.strokeStyle = CSSV.key; ctx.fillStyle = CSSV.key; ctx.lineWidth = 1.25;
      if (k.tween !== 'none' && nx) {
        ctx.beginPath(); ctx.moveTo(x0 + CW / 2 + 5, cy); ctx.lineTo(x1 - CW / 2 + 1, cy); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(x1 - CW / 2 - 4, cy - 4); ctx.lineTo(x1 - CW / 2 + 1, cy); ctx.lineTo(x1 - CW / 2 - 4, cy + 4); ctx.stroke();
      } else if (has && x1 - x0 > CW) {
        ctx.strokeRect(x1 - CW + 4.5, cy - 4.5, CW - 9, 9);
      }
      ctx.beginPath(); ctx.arc(x0 + CW / 2, cy, 3.6, 0, Math.PI * 2);
      if (has) ctx.fill(); else { ctx.fillStyle = CSSV.cell; ctx.fill(); ctx.stroke(); }
      if (k.sound) { ctx.fillStyle = CSSV.fg; ctx.font = '700 10px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('♪', x0 + CW / 2, cy + 11); ctx.textAlign = 'start'; }
      if (k.scene) { ctx.fillStyle = CSSV.accent; ctx.font = '700 9px sans-serif'; ctx.textAlign = 'center'; ctx.fillText('S', x0 + CW / 2 + 9, cy - 6); ctx.textAlign = 'start'; }
      if (k.script) { ctx.fillStyle = CSSV.fg; ctx.font = '700 9px ' + 'sans-serif'; ctx.textAlign = 'center'; ctx.fillText('a', x0 + CW / 2, cy - 6); ctx.textAlign = 'start'; }
    }
    ctx.restore();
    drawWaves(ctx, l, y, cy, n);
    if(n>=1){
      ctx.strokeStyle=CSSV.key;ctx.lineWidth=1.5;
      ctx.beginPath();ctx.moveTo(n*CW+11.5,cy-5);ctx.lineTo(n*CW+11.5,cy+5);ctx.moveTo(n*CW+14.5,cy-5);ctx.lineTo(n*CW+14.5,cy+5);ctx.stroke();
    }
    { const fi = S.fsel && fselInfo(); if (fi && fi.layers.includes(l)) { ctx.fillStyle = CSSV.accent; ctx.globalAlpha = 0.25; ctx.fillRect(fi.a * CW, y, (fi.b - fi.a + 1) * CW, RH); ctx.globalAlpha = 1; } }
    if (l.id === S.layerId) { ctx.strokeStyle = CSSV.accent; ctx.lineWidth = 2; ctx.strokeRect(S.frame * CW + 1, y + 1, CW - 2, RH - 2); }
  });
  const px = S.frame * CW + CW / 2;
  ctx.strokeStyle = CSSV.playhead; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(px, 0); ctx.lineTo(px, Hc); ctx.stroke();

  for(const f of onionPins()){ctx.save();ctx.globalAlpha=S.onion.on ? .85 : .4;ctx.lineWidth=2;ctx.strokeStyle=onionColor(f);ctx.strokeRect(f*CW+1,1,CW-2,Math.max(1,Hc-2));ctx.restore();}
  ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
  const size=Math.min(CW-2,RH-4,22);
  ctx.font='bold '+size+'px sans-serif';
  ls.forEach((l,row)=>{
    for(const k of l.kfs)if(k.pendingFrom!=null){
      const x=(k.f+.5)*CW,y=(row+.5)*RH;
      ctx.fillStyle='#ffda65';ctx.fillRect(x-size/2,y-size/2-1,size,size+2);
      ctx.fillStyle='#20192f';ctx.fillText('?',x,y+1);
      const hint=priorTransition(l,k);
      if(hint!=='key'&&k.f+1<n&&!C.kfAt(l,k.f+1)){
        ctx.save();ctx.globalAlpha=.72;ctx.fillStyle=CSSV.fg;
        ctx.font='bold '+Math.min(11,CW-2)+'px sans-serif';
        ctx.fillText(hint==='motion'?'T':'S',x+CW,y);ctx.restore();
      }
    }
    if(pendingHover?.l===l){
      const prev=pendingChoice(l,pendingHover.f)?.prev;
      if(prev){ctx.lineWidth=2;ctx.strokeStyle=CSSV.accent;ctx.strokeRect(prev.f*CW+1,row*RH+1,CW-2,RH-2);}
    }
  });
  ctx.restore();
  const rc = rctx;
  rc.setTransform(dpr, 0, 0, dpr, 0, 0);
  rc.fillStyle = CSSV.panel; rc.fillRect(0, 0, W, RULER);
  rc.strokeStyle = CSSV.line; rc.lineWidth = 1;
  rc.beginPath(); rc.moveTo(0, RULER - 0.5); rc.lineTo(W, RULER - 0.5); rc.stroke();
  rc.fillStyle = CSSV.mut; rc.strokeStyle = CSSV.line; rc.font = MONO; rc.textAlign = 'center'; rc.textBaseline = 'middle';
  rc.beginPath();
  for (let f = 0; f < n; f++) {
    const major = (f + 1) % 5 === 0 || f === 0;
    const x = f * CW + CW / 2;
    rc.moveTo(x, RULER - (major ? 6 : 3)); rc.lineTo(x, RULER);
    if (major) rc.fillText(String(f + 1), x, 9);
  }
  rc.stroke();
  rc.fillStyle = CSSV.playhead;
  rc.beginPath(); rc.rect(S.frame * CW + 1, 2, CW - 2, RULER - 8); rc.fill();
  rc.beginPath(); rc.moveTo(px - 4, RULER - 6); rc.lineTo(px + 4, RULER - 6); rc.lineTo(px, RULER - 1); rc.closePath(); rc.fill();
  rc.fillStyle = '#fff'; rc.fillText(String(S.frame + 1), px, 9);
  for(const f of onionPins()){const x=f*CW+CW/2,c=onionColor(f);rc.save();rc.globalAlpha=S.onion.on?1:.45;rc.fillStyle=c;rc.strokeStyle=CSSV.panel;rc.lineWidth=2;rc.beginPath();rc.moveTo(x,RULER-10);rc.lineTo(x+4,RULER-6);rc.lineTo(x,RULER-2);rc.lineTo(x-4,RULER-6);rc.closePath();rc.stroke();rc.fill();rc.restore();}
}

/* ---------- timeline interaction ---------- */
let tlDrag = null,pendingHover=null;
tlC.addEventListener('pointerleave',()=>{if(pendingHover){pendingHover=null;invalidate();}});
// Keep every content-bearing key, including hidden and locked layers.
function timelineTailMinimum() {
  let n=S.edit.length?1:(S.doc.camera?.keys?.at(-1)?.f||0)+1;
  for(const l of layers())for(const k of l.kfs)
    if(k.objs.length||k.sound||k.script||k.label||k.scene)n=Math.max(n,k.f+1);
  return n;
}
function timelineTailHit(e) {
  const r=tlC.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  return !REC.armed&&y>=0&&y<layers().length*RH&&
    x>=S.doc.frames*CW+6&&x<=S.doc.frames*CW+22;
}
function timelineTailApply(d,n) {
  S.doc.frames=n;
  for(const [l,keys] of d.keys)l.kfs=keys.filter(k=>k.f<n);
  d.owner.onionFrames=d.pins.filter(f=>f<n);
  S.frame=Math.min(d.frame,n-1);S.fsel=null;
  updateTime();invalidate();
}
function timelineTailMove(e) {
  const d=tlDrag;if(d?.type!=='tail')return;
  if(e)d.clientX=e.clientX;
  const x=d.clientX-tlC.getBoundingClientRect().left;
  const n=Math.max(d.min,Math.floor((x-d.offset)/CW)+1);
  if(n!==S.doc.frames){timelineTailApply(d,n);sizeTimeline();}
}
function timelineTailScroll() {
  const d=tlDrag;if(d?.type!=='tail')return;
  const r=tlScroll.getBoundingClientRect();
  if(d.clientX>r.right-28){tlScroll.scrollLeft+=12;timelineTailMove();}
  else if(d.clientX<r.left+28){tlScroll.scrollLeft-=12;timelineTailMove();}
  d.raf=requestAnimationFrame(timelineTailScroll);
}
function timelineTailEnd(cancel=false) {
  const d=tlDrag;if(d?.type!=='tail')return;
  cancelAnimationFrame(d.raf);
  const n=S.doc.frames;
  S.doc.frames=d.frames;
  for(const [l,keys] of d.keys)l.kfs=keys;
  d.owner.onionFrames=d.originalPins;
  S.frame=d.frame;S.fsel=d.fsel;tlDrag=null;
  if(!cancel&&n!==d.frames){pushUndo();timelineTailApply(d,n);commit();}
  refreshAll();tlC.style.cursor='';tlC.title='';
}
window.addEventListener('blur',()=>timelineTailEnd(true));
document.addEventListener('keydown',e=>{
  if(tlDrag?.type==='tail'&&(e.key==='Escape'||((e.ctrlKey||e.metaKey)&&/^[zy]$/i.test(e.key)))){
    timelineTailEnd(true);
    if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();}
  }
},true);
tlC.addEventListener('lostpointercapture',()=>timelineTailEnd(true));
function cellAt(e, canvas) {
  const r = canvas.getBoundingClientRect();
  const x = e.clientX - r.left, y = e.clientY - r.top;
  return { f: clamp(Math.floor(x / CW), 0, S.doc.frames - 1), row: Math.floor(y / RH) };
}
tlC.addEventListener('pointerdown', (e) => {
  if (e.button === 2) return;
  tlC.setPointerCapture(e.pointerId);
  if (S.playing) stopPlay();
  if(timelineTailHit(e)) {
    tlDrag={type:'tail',frames:S.doc.frames,min:timelineTailMinimum(),frame:S.frame,
      fsel:S.fsel,keys:layers().map(l=>[l,l.kfs.slice()]),owner:onionOwner(),
      originalPins:onionOwner().onionFrames,pins:onionPins().slice(),clientX:e.clientX,
      offset:e.clientX-tlC.getBoundingClientRect().left-(S.doc.frames*CW-CW/2)};
    tlDrag.raf=requestAnimationFrame(timelineTailScroll);
    e.preventDefault();return;
  }
  const c = cellAt(e, tlC), ls = layers().slice().reverse(), l = ls[c.row];
  if ((e.ctrlKey||e.metaKey) && l && e.button===0) {
    e.preventDefault();selectFrameArt(l,c.f);return;
  }
  if (e.shiftKey && l) {
    const from = S.fsel && S.fsel.lid === l.id && !S.fsel.all ? S.fsel.anchor : S.frame;
    S.fsel = { lid: l.id, a: Math.min(from, c.f), b: Math.max(from, c.f), anchor: from, all: false };
    selectLayer(l.id); setFrame(c.f); drawTimeline(); return;
  }
  const fi = S.fsel && fselInfo();
  if (fi && l && c.f >= fi.a && c.f <= fi.b && fi.layers.includes(l) && c.f > 0 && fi.b > fi.a) {
    selectLayer(l.id); setFrame(c.f);
    tlDrag = { type: 'range', cur: c.f, moved: false, only: new Set(fi.layers.flatMap((x) => x.kfs.filter((k) => k.f >= fi.a && k.f <= fi.b))) }; return;
  }
  S.fsel = null;
  if (l) selectLayer(l.id);
  setFrame(c.f);
  const kf = l && C.kfAt(l, c.f);
  if (kf) autoTab('frame');
  tlDrag = kf && kf.f > 0 ? { type: 'kf', layer: l, cur: c.f, moved: false } : { type: 'scrub' };
  if(l&&e.button===0&&!e.altKey&&e.clientX-tlC.getBoundingClientRect().left<S.doc.frames*CW&&pendingChoice(l,c.f))
    tlDrag.choice={l,...c,x:e.clientX,y:e.clientY};
});
tlC.addEventListener('pointermove', (e) => {
  if (!tlDrag) {
    const c=cellAt(e,tlC),l=layers().slice().reverse()[c.row];
    const hover=!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&e.clientX-tlC.getBoundingClientRect().left<S.doc.frames*CW&&pendingChoice(l,c.f);
    if(hover||pendingHover){pendingHover=hover?{l,f:c.f}:null;invalidate();}
    if(hover){tlC.style.cursor='pointer';tlC.title=hover.prev?'Apply changes to frame '+(hover.prev.f+1)+' (Undo restores ?)':'Keep as keyframe';return;}
    const hit=timelineTailHit(e);tlC.style.cursor=hit?'ew-resize':'';
    tlC.title=hit?'Drag to extend frames or trim empty trailing frames':'';return;
  }
  if(tlDrag.choice&&Math.hypot(e.clientX-tlDrag.choice.x,e.clientY-tlDrag.choice.y)>5)delete tlDrag.choice;
  if(tlDrag.type==='tail') {
    timelineTailMove(e);
    return;
  }
  const c = cellAt(e, tlC);
  if (tlDrag.type === 'scrub') setFrame(c.f);
  else if (tlDrag.type === 'range') {
    const fi = fselInfo();
    if (fi && c.f !== tlDrag.cur) {
      const dl = c.f - tlDrag.cur;
      if (!tlDrag.moved) pushUndo();
      if (C.moveKeyframes(fi.layers, fi.a, fi.b, dl, S.doc, tlDrag.only)) {
        tlDrag.moved = true; tlDrag.cur = c.f;
        S.fsel.a += dl; S.fsel.b += dl; if (S.fsel.anchor != null) S.fsel.anchor += dl;
        S.frame = clamp(S.frame + dl, 0, S.doc.frames - 1); updateTime(); invalidate();
      } else if (!tlDrag.moved) { H.stack.pop(); updateHistoryButtons(); }
    }
  } else if (c.f !== tlDrag.cur && c.f > 0 && !C.kfAt(tlDrag.layer, c.f)) {
    if (!tlDrag.moved) { pushUndo(); tlDrag.moved = true; }
    C.moveKeyframe(tlDrag.layer, tlDrag.cur, c.f);
    tlDrag.cur = c.f; S.frame = c.f; updateTime(); invalidate();
  }
});
const endTl = e => {
  const q=tlDrag?.choice;
  if(q&&!tlDrag.moved&&e?.type==='pointerup'&&Math.hypot(e.clientX-q.x,e.clientY-q.y)<=5){
    const c=cellAt(e,tlC);
    if(c.row===q.row&&c.f===q.f){pendingHover=null;resolvePending(q.l,q.f);}
  }
  if(tlDrag?.type==='tail'){timelineTailEnd();return;} if (tlDrag && tlDrag.moved) commit(); tlDrag = null; };
tlC.addEventListener('pointerup', endTl); tlC.addEventListener('pointercancel', () => {if(tlDrag?.type==='tail')timelineTailEnd(true);else endTl();});
function onionPinHit(e) {
  const r=tlR.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
  if(y<RULER-13||y>RULER)return null;
  return onionPins().find(f=>Math.abs(x-(f*CW+CW/2))<=7)??null;
}
function onionPinDragMove(e) {
  const d=tlDrag;if(d?.type!=='onion-pin')return;
  if(d.doc!==S.doc||d.owner!==onionOwner()){onionPinDragEnd(true);return;}
  const f=cellAt(e,tlR).f;if(f===d.to)return;
  d.to=f;d.owner.onionFrames=Array.from(new Set(d.before.map(n=>n===d.from?f:n))).sort((a,b)=>a-b);
  syncOnionUI();invalidate();
}
function onionPinDragEnd(cancel=false) {
  const d=tlDrag;if(d?.type!=='onion-pin')return;
  tlDrag=null;tlR.style.cursor='';
  const after=d.owner.onionFrames.slice();d.owner.onionFrames=d.before.slice();
  if(!cancel&&d.doc===S.doc&&d.owner===onionOwner()&&JSON.stringify(after)!==JSON.stringify(d.before)){
    pushUndo();d.owner.onionFrames=after;commit();
  }
  syncOnionUI();invalidate();clearTimeout(saveTimer);saveTimer = 0;
}
window.addEventListener('blur',()=>onionPinDragEnd(true));
document.addEventListener('keydown',e=>{if(tlDrag?.type==='onion-pin'&&(e.key==='Escape'||((e.ctrlKey||e.metaKey)&&/^[zy]$/i.test(e.key)))){onionPinDragEnd(true);if(e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();}}},true);
tlR.addEventListener('pointerdown', (e) => {
  if(e.button!==0)return;
  const pin=!e.shiftKey?onionPinHit(e):null;
  if(pin!==null){
    if(S.playing)stopPlay();clearTimeout(saveTimer);
    tlDrag={type:'onion-pin',owner:onionOwner(),doc:S.doc,before:onionPins(),from:pin,to:pin};
    tlR.setPointerCapture(e.pointerId);tlR.style.cursor='grabbing';e.preventDefault();return;
  }
  tlR.setPointerCapture(e.pointerId); if (S.playing) stopPlay();
  const f = cellAt(e, tlR).f;
  if (e.shiftKey) { const from = S.fsel && S.fsel.all ? S.fsel.anchor : S.frame; S.fsel = { a: Math.min(from, f), b: Math.max(from, f), anchor: from, all: true }; setFrame(f); drawTimeline(); return; }
  S.fsel = null; tlDrag = { type: 'scrub' }; setFrame(f);
});
tlR.addEventListener('pointermove', (e) => {
  if(tlDrag?.type==='onion-pin'){onionPinDragMove(e);return;}
  if (tlDrag && tlDrag.type === 'scrub') setFrame(cellAt(e, tlR).f);
  else if(!tlDrag){const pin=onionPinHit(e);tlR.style.cursor=pin===null?'':'grab';tlR.title=pin===null?'':'Drag to move onion skin reference '+(pin+1);}
});
tlR.addEventListener('pointerup',e=>{if(tlDrag?.type==='onion-pin'){onionPinDragMove(e);onionPinDragEnd();}else endTl();});
tlR.addEventListener('pointercancel',()=>{if(tlDrag?.type==='onion-pin')onionPinDragEnd(true);else endTl();});
tlR.addEventListener('lostpointercapture',()=>{if(tlDrag?.type==='onion-pin')onionPinDragEnd(true);});
tlC.addEventListener('contextmenu', (e) => {
  e.preventDefault();
  const onionReturn={frame:S.frame,layer:S.layerId,sel:S.sel.map(q=>({...q}))};
  const restoreOnionContext=()=>{setFrame(onionReturn.frame);selectLayer(onionReturn.layer,true);S.sel=onionReturn.sel;pruneSel();refreshProps();invalidate();};
  const c = cellAt(e, tlC), l = layers().slice().reverse()[c.row];
  if (l) selectLayer(l.id);
  setFrame(c.f);
  showMenu(null, [
    { label: 'Copy Frames', fn: () => l && copySelectedFrames(l, c.f), disabled: !l || l.locked },
    { label: 'Cut Selected Frames', fn: () => l && cutSelectedFrames(l, c.f), disabled: !l || l.locked },
    { label: 'Paste Across Keyframes', fn: pasteAcrossKeys, disabled: !l || !S.clipboard.length || !fselInfo()?.layers.includes(l) },
    { label: 'Paste Frames', fn: () => l && pasteSelectedFrames(l, c.f), disabled: !l || l.locked || !copiedFrames },
    { label: 'Clear Selected Frames', fn: () => l && clearSelectedFrames(l, c.f), disabled: !l || l.locked },
    '-',
    { label: 'Light as onion skin', fn: () => {restoreOnionContext();onionPinFrames(l,c.f);} },
    { label: 'Remove onion skin references', fn: () => {restoreOnionContext();onionPinFrames(l,c.f,true);}, disabled: !onionPins().some(f=>{const r=onionRange(l,c.f);return f>=r.a&&f<=r.b;}) },
    '-',
    { label: 'Insert frame', kbd: 'F5', fn: () => frameAction('frame') },
    { label: 'Insert keyframe', kbd: 'F6', fn: () => frameAction('key') },
    { label: 'Insert blank keyframe', kbd: 'F7', fn: () => frameAction('blank') },
    '-',
    { label: 'Remove Selected Frames', kbd: '⇧F5', fn: () => l && removeSelectedFrames(l,c.f), disabled: !l || l.locked },
    { label: 'Clear keyframe', kbd: '⇧F6', fn: () => frameAction('clearkey') },
    '-',
    { label: 'Create motion tween', fn: () => frameAction('motion') },
    { label: 'Create shape tween', fn: () => frameAction('shape') },
    { label: 'Remove tween', fn: () => frameAction('notween') },
    '-',
    { label: 'Reverse selected frames', fn: () => frameAction('reverse') }
  ], { x: e.clientX, y: e.clientY });
});

/* ---------- playback ---------- */
let playRAF = 0, lastT = 0, acc = 0;
const PLAY_ICO = '<path d="M4 2.5v11l9-5.5z"/>', PAUSE_ICO = '<path d="M3.5 2.5h3.2v11H3.5zM9.3 2.5h3.2v11H9.3z"/>';
function setPlayIcon() { document.body.classList.toggle('timeline-playing',S.playing);if(S.playing)hideGradientPopup(); $('#playIco').innerHTML = S.playing ? PAUSE_ICO : PLAY_ICO; $('#pPlay').setAttribute('aria-label', S.playing ? 'Stop' : 'Play'); }
function startPlay() {
  if (REC.armed) recordSetArmed(false);
  if (S.playing) return;
  S.playing = true;SK.rigidPick=null;SK.binding=false;SK.bindTarget=null;skeletonBadgeSchedule(false);SK.angleEdit=null;SK.angleHover=null;SK.hover=null;SK.add=false;skeletonMenuSync();
  if (S.frame >= S.doc.frames - 1 && !S.loop) S.frame = 0;
  lastT = performance.now(); acc = 0; setPlayIcon();
  playRAF = requestAnimationFrame(playTick);
}
function playTick(now) {
  if (!S.playing) return;
  acc = Math.min(acc + now - lastT, 300); lastT = now;
  const step = 1000 / S.doc.fps;
  let moved = false;
  while (acc >= step) {
    acc -= step;
    let f = S.frame + 1;
    if (f >= S.doc.frames) { if (S.loop) f = 0; else { S.frame = S.doc.frames - 1; stopPlay(); updateTime(); return; } }
    S.frame = f; moved = true;
  }
  if (moved) { updateTime(); keepPlayheadVisible(); invalidate(); }
  playRAF = requestAnimationFrame(playTick);
}
function stopPlay() { S.playing = false; cancelAnimationFrame(playRAF); setPlayIcon(); pruneSel(); invalidate(); refreshProps(); }
function togglePlay() { S.playing ? stopPlay() : startPlay(); }

/* ---------- properties panel ---------- */
const setVal = (el, v) => { if (document.activeElement !== el) el.value = v; };
function refreshTransformFields() {
  const one = singleSel();
  const ids = ['tx', 'ty', 'tw', 'th', 'tr'];
  for (const id of ids) $('#' + id).disabled = !one;
  if (!one) { ids.forEach((id) => setVal($('#' + id), '')); return; }
  const o = one.o, lb = localBounds(o), wb = worldBounds(o);
  if (!lb || !wb) return;
  const r1 = (v) => String(Math.round(v * 10) / 10);
  setVal($('#tx'), r1((wb.x0 + wb.x1) / 2)); setVal($('#ty'), r1((wb.y0 + wb.y1) / 2));
  setVal($('#tw'), r1((lb.x1 - lb.x0) * Math.abs(o.t.sx))); setVal($('#th'), r1((lb.y1 - lb.y0) * Math.abs(o.t.sy)));
  setVal($('#tr'), r1(o.t.r));
}
// Editor clipboard: gradients are fitted in each path's local bounding box.
let gradientClipboard = null;
function gradientCopySource() {
  const one = singleSel();
  return one?.o.kind === 'path' && one.o.grad && C.contoursBounds(one.o.contours) ? one.o : null;
}
function gradientPasteTargets() {
  return selEval().filter(s => {
    const l = getLayer(s.lid);
    if (!l || l.locked || l.visible === false) return false;
    let found = false;
    walkPaths(s.o, p => { if (p.kind === 'path' && C.contoursBounds(p.contours)) found = true; });
    return found;
  });
}
function copyGradient() {
  const p = gradientCopySource();
  if (!p) return;
  gradientClipboard = { grad: C.clone(p.grad), bounds: C.contoursBounds(p.contours), fill: p.fill || p.grad.stops[0].c, fa: C.nz(p.fa, 1) };
  refreshProps(); toast('Gradient copied. Select figures and click Paste gradient.');
}
function pasteGradient() {
  if (!gradientClipboard) return;
  const targets = gradientPasteTargets();
  if (!targets.length) return;
  if (REC.armed) { protest('Gradient paste: leave Record mode first.'); return; }
  pushUndo();
  for (const lid of new Set(targets.map(s => s.lid))) C.ensureEditable(getLayer(lid), S.frame);
  const src = gradientClipboard, a = src.bounds;
  for (const s of targets) {
    const o = findEditable(s.lid, s.id); if (!o) continue;
    walkPaths(o, p => {
      if (p.kind !== 'path') return;
      const b = C.contoursBounds(p.contours); if (!b) return;
      const sx = Math.max(b.x1-b.x0, 1) / Math.max(a.x1-a.x0, 1);
      const sy = Math.max(b.y1-b.y0, 1) / Math.max(a.y1-a.y0, 1);
      const g = C.clone(src.grad), m = g.m;
      g.m = [sx*m[0], sy*m[1], sx*m[2], sy*m[3], b.x0+sx*(m[4]-a.x0), b.y0+sy*(m[5]-a.y0)];
      p.grad = g; p.kSavedGradient = C.clone(g); p.fill = src.fill; p.fa = src.fa;
    });
  }
  commit(); updateHistoryButtons();
}
let gsIndex=0,gsOwner=null;
function selectColourPoint(i){
  gsIndex=i;
  const one=singleSel();
  if(one?.o.grad)kGradSelected={lid:one.lid,id:one.id,part:'s',i};
  gsSync();invalidate();
}
function gsSync(gr,one){
  if(!arguments.length){
    const first=selEval()[0];one=singleSel();
    if(first)walkPaths(first.o,p=>{if(!gr)gr=p.grad;});
  }
  $('#gradBox').style.display=gr?'':'none';
  const owner=one?.id||S.sel[0]?.id;
  if(gsOwner!==owner||!gr){gsOwner=owner;gsIndex=0;kGradSelected=null;hideGradientPopup();}
  if(!gr)return;
  const stops=gr.stops,list=$('#gstops'),bar=$('#gStrip');
  if(!stops.length){$('#gradBox').style.display='none';hideGradientPopup();return;}
  gsIndex=clamp(gsIndex,0,stops.length-1);
  const css=stops.slice().sort((a,b)=>a.o-b.o).map(s=>s.c+Math.round(clamp(C.nz(s.a,1),0,1)*255).toString(16).padStart(2,'0')+' '+s.o*100+'%');
  bar.style.backgroundImage='linear-gradient(to right,'+css.join(',')+'), repeating-conic-gradient(#ccc 0 25%,white 0 50%)';
  if(bar.children.length!==stops.length){
    bar.replaceChildren();
    stops.forEach((s,i)=>{
      const b=document.createElement('button');b.type='button';b.dataset.i=i;
      b.setAttribute('aria-label','Colour point '+(i+1));bar.appendChild(b);
    });
  }
  stops.forEach((s,i)=>{
    const b=bar.children[i];b.style.left=s.o*100+'%';b.style.background=s.c;
    b.setAttribute('aria-pressed',String(i===gsIndex));
  });
  if(!list.children.length){
    const d=document.createElement('div');d.className='gs';
    d.innerHTML='<div class="gsHead"><span>Colour</span><input type="color" class="gc" aria-label="Stop colour"><button type="button" class="gx btn" aria-label="Remove stop">Delete</button></div>'+
      ['Position','Opacity'].map((name,i)=>'<div class="gsLine"><span>'+name+'</span><input type="range" min="0" max="100" aria-label="'+name+'"><input type="number" class="'+(i?'ga':'go')+'" min="0" max="100" step="1" aria-label="Stop '+name.toLowerCase()+' in percent">%</div>').join('');
      for(const input of d.querySelectorAll('.go,.ga')){
        const wrap=document.createElement('span');wrap.className='gs-number';input.before(wrap);wrap.appendChild(input);
        const arrows=document.createElement('span');arrows.className='gs-arrows';wrap.appendChild(arrows);
        for(const direction of [1,-1]){
          const button=document.createElement('button');button.type='button';button.className='gs-step';button.textContent=direction>0?'▴':'▾';
          button.setAttribute('aria-label',(direction>0?'Increase ':'Decrease ')+input.getAttribute('aria-label'));
          button.title='Click: '+(direction>0?'+1':'−1')+'; double-click: '+(direction>0?'+50':'−50')+' percentage points';
          let base=0;button.addEventListener('click',e=>{
            if(e.detail!==2)base=+input.value||0;
            input.value=clamp(base+direction*(e.detail===2?50:1),0,100);
            input.dispatchEvent(new Event('input',{bubbles:true}));input.dispatchEvent(new Event('change',{bubbles:true}));
          });
          button.addEventListener('dblclick',e=>e.preventDefault());arrows.appendChild(button);
        }
      }
    list.appendChild(d);
  }
  const d=list.firstElementChild,st=stops[gsIndex];d.dataset.i=gsIndex;
  d.querySelector('.gc').value=st.c;
  for(const [i,name] of ['.go','.ga'].entries()){
    const input=d.querySelector(name),v=Math.round((i?C.nz(st.a,1):st.o)*100);
    if(document.activeElement!==input)input.value=v;
    d.querySelectorAll('input[type=range]')[i].value=v;
  }
  d.querySelector('.gx').disabled=stops.length<=2;
}
let gradientPicking=false;
function hideGradientPopup(){
  gradientPicking=false;
  const pop=$('#gradientPopup');
  if(pop&&!pop.hidden){pop.style.visibility='';pop.hidden=true;$('#gStrip').after($('#gstops'));}
}
function applyGradientSwatch(value){
  const input=$('#gstops .gc');
  input.value=value;input.dispatchEvent(new Event('input',{bubbles:true}));
  input.dispatchEvent(new Event('change',{bubbles:true}));
}
function showGradientPopup(d){
  const pop=$('#gradientPopup'),r=stage.getBoundingClientRect(),[x,y]=w2s(d.start.x,d.start.y);
  const recent=window.gradientProjectColours?.()||[];
  const colors=[...new Set([...recent.filter(Boolean).reverse(),'#FF5656','#FF9733','#FFE054','#70DC60','#4698FF','#9850DE','#FFFFFF','#B8B8B8','#111111','#854632','#FF8ABD','#58E4DF'])].slice(0,12);
  const swatches=$('#gradientSwatches');swatches.replaceChildren();
  for(const hex of colors){
    const button=document.createElement('button');button.type='button';button.title=hex;
    button.style.backgroundColor=hex;button.setAttribute('aria-label','Use '+hex);
    button.onclick=()=>applyGradientSwatch(hex);swatches.appendChild(button);
  }
  S.gradientAdd=null;
  pop.insertBefore($('#gstops'),pop.lastChild);pop.hidden=false;
  const w=pop.offsetWidth,h=pop.offsetHeight,X=r.left+x,Y=r.top+y;
  const above=Y-h-24,below=Y+24;
  let left=X-w/2,top=above;
  if(above<6){
    if(X+w+30<innerWidth){left=X+24;top=Y-h/2;}
    else if(X-w>30){left=X-w-24;top=Y-h/2;}
    else top=below+h<=innerHeight-6||Y<innerHeight/2?below:above;
  }
  pop.style.left=clamp(left,6,innerWidth-w-6)+'px';
  pop.style.top=clamp(top,6,innerHeight-h-6)+'px';
}
window.gsSync = () => gsSync();
function refreshSelectionActions(sels){
  const unlocked=sels.filter(s=>!getLayer(s.lid)?.locked),ids=new Set(unlocked.map(s=>s.id));
  let backward=false,forward=false;
  for(const lid of new Set(unlocked.map(s=>s.lid))){
    const objs=C.evalLayerObjs(getLayer(lid),S.frame);
    for(let i=0;i<objs.length;i++)if(ids.has(objs[i].id)){
      if(i>0&&!ids.has(objs[i-1].id))backward=true;
      if(i+1<objs.length&&!ids.has(objs[i+1].id))forward=true;
    }
  }
  const group=!REC.armed&&unlocked.length===sels.length&&unlocked.length>1&&new Set(unlocked.map(s=>s.lid)).size===1&&!unlocked.some(s=>s.o.mirror||s.o.skel||s.o.sbind||s.o.skin);
  const ungroup=unlocked.some(s=>s.o.kind==='group')&&!sels.some(s=>s.o.mirror||s.o.skin||
    (s.o.sbind && (s.o.kind!=='group'||REC.armed)));
  const enabled={backward,forward,back:backward,front:forward,group,ungroup};
  document.querySelectorAll('#kSelectBar [data-karrange]').forEach(b=>{b.disabled=!enabled[b.dataset.karrange];});
  return enabled;
}
function smartSelection(sels) {
  const st=sels[0]?.o.smartStroke;
  const shared=st && sels.every(s=>s.o.smartStroke?.id===st.id) ? st : null;
  const valid=sels.every(({lid,o})=>!getLayer(lid).locked && !getLayer(lid).mask &&
    o.kind==='path' && !o.skel && !o.invisMask && (shared || o.fill));
  return {shared,enabled:valid && !REC.armed && (!!shared || sels.length>1)};
}
function editSmartStroke(patch) {
  const sels=selEval(), {shared,enabled}=smartSelection(sels);
  if(!enabled || (patch && !shared))return;
  const first=sels[0].o;
  const next=patch ? {...shared,...patch} : shared ? null :
    {id:uid(),color:first.stroke || S.style.stroke || '#121428',width:first.sw || 1,both:false};
  const changes=[];
  function visit(o,l){
    if(shared ? o.smartStroke?.id===shared.id : sels.some(s=>s.lid===l.id && s.id===o.id)){
      changes.push({o,l});
    }
    if(o.kind==='group')for(const ch of o.children)visit(ch,l);
  }
  for(const l of layers())for(const k of l.kfs)for(const o of k.objs)visit(o,l);
  if(changes.some(({l})=>l.locked)){refreshProps();return toast('Unlock all Smart Stroke layers first.');}
  if(!changes.length)return;
  pushUndo();
  for(const {o} of changes){
    if(next)o.smartStroke={...next};
    else delete o.smartStroke;
  }
  commit();updateHistoryButtons();
}
function refreshProps() {
  if (!S.doc) return;
  skeletonPanel();
  const sels = selEval(), one = sels.length === 1 ? sels[0] : null, st = S.style;
  $('#across').disabled=!one||!!layers().find(l=>l.id===one.lid)?.locked;
  const smart=smartSelection(sels);
  $('#bSmart').disabled=!smart.enabled;
  $('#bSmart').setAttribute('aria-pressed',String(!!smart.shared));
  $('#bSmart').title=smart.shared?'Remove Smart Stroke from the entire group':'Smart Stroke — select two or more filled shapes';
  $('#smartPanel').hidden=!smart.shared;
  if(smart.shared){
    $('#smartColor').value=smart.shared.color;
    $('#smartWidth').value=smart.shared.width;
    $('#smartBoth').checked=smart.shared.both;
    for(const input of $$('#smartPanel input'))input.disabled=!smart.enabled;
  }
  const selectionActions=refreshSelectionActions(sels);refreshEditorHideButtons();
  $('#selInfo').textContent = sels.length ? (one ? (one.o.mirror ? 'mirror' : one.o.kind === 'group' ? 'group' : one.o.kind === 'clip' ? 'symbol' : one.o.kind === 'text' ? 'text' : one.o.kind === 'image' ? 'image' : 'path') : sels.length + ' objects') : 'none';
  let src = null;
  if (sels.length) walkPaths(sels[0].o, (p) => { if (!src) src = p; });
  const fill = src ? src.fill : (st.fillOn ? st.fill : null), stroke = src ? src.stroke : (st.strokeOn ? st.stroke : null);
  $('#fillOn').checked = !!fill; setVal($('#fillC'), fill || st.fill); setVal($('#fillA'), Math.round((src ? C.nz(src.fa, 1) : st.fa) * 100));
  $('#strokeOn').checked = !!stroke; setVal($('#strokeC'), stroke || st.stroke); setVal($('#strokeA'), Math.round((src ? C.nz(src.sa, 1) : st.sa) * 100));
  const gr = src && src.grad;
  const gType = gr ? gr.type : src ? 'solid' : (st.fillType || 'solid');
  setVal($('#fillType'), gType); setVal($('#fill2'), gr ? gr.stops[gr.stops.length - 1].c : st.fill2 || '#FFFFFF');
  $('#fill2').style.display = gr || gType !== 'solid' ? '' : 'none';
  $('#gEdit').checked = st.gradEdit !== false;
  gsSync(gr, one);
  $('#gCopy').disabled = !gradientCopySource();
  $('#gPaste').disabled = !gradientClipboard || !gradientPasteTargets().length;
  let tx = null;
  for (const s of sels) if (s.o.kind === 'text') { tx = s.o; break; }
  const tr0 = tx ? tx.runs[0] : null;
  setVal($('#tColour'),textEd?.r0.c||tr0?.c||(st.fillOn?st.fill:'#000000'));
  $('#tAuto').checked=st.textAuto!==false;
  setVal($('#tFont'), tr0 ? tr0.font : st.font); setVal($('#tSize'), tr0 ? tr0.size : st.size);
  $('#tBold').checked = tr0 ? !!tr0.b : st.bold; $('#tItalic').checked = tr0 ? !!tr0.i : st.italic; setVal($('#tAlign'), tx ? tx.align || 'left' : st.align);
  { const k = curLayer() && C.kfAt(curLayer(), S.frame), nm = one && (one.o.kind === 'clip' || one.o.kind === 'text') ? one.o : null;
    $('#kfScript').disabled = !k; $('#kfLabel').disabled = !k; $('#iname').disabled = !nm;
    { const cl = one && one.o.kind === 'clip' ? one.o : null; $('#iclipRow').style.display = cl ? '' : 'none';
      if (cl) { setVal($('#itype'), cl.btn ? 'btn' : cl.mc ? 'mc' : 'gr'); setVal($('#imode'), cl.mode || 'loop'); setVal($('#ifirst'), (cl.first || 0) + 1); $('#imode').style.display = $('#ifirst').style.display = cl.mc || cl.btn ? 'none' : ''; }
      $('#iscriptRow').style.display = cl && (cl.mc || cl.btn) ? '' : 'none'; setVal($('#iscript'), cl && cl.script || ''); }
    setVal($('#kfScript'), k && k.script || ''); setVal($('#kfLabel'), k && k.label || ''); setVal($('#iname'), nm && nm.name || '');
    refreshSoundSelect();
    $('#kfSound').disabled = !k; $('#kfSync').disabled = !k; $('#kfLoop').disabled = !k; $('#sndPlay').disabled = !k;
    { const sd = k && k.sound; setVal($('#kfSound'), sd ? sd.name : ''); setVal($('#kfSync'), sd ? sd.sync || 'event' : 'event'); setVal($('#kfLoop'), sd ? Math.max(0, sd.loop | 0) : 0); }
    $('#scriptInfo').textContent = k ? (k.script ? 'on frame ' + fnum(S.frame) : 'frame ' + fnum(S.frame)) : 'select a keyframe'; }
  setVal($('#sw'), src ? src.sw : st.sw); setVal($('#swValue'), src ? src.sw : st.sw); setVal($('#cap'), src ? src.cap || 'round' : st.cap); setVal($('#join'), src ? src.join || 'round' : st.join); setVal($('#dash'), src ? src.dash || 'solid' : st.dash || 'solid');
  syncTracks(src||st);
  setVal($('#opac'), one ? Math.round(C.nz(one.o.op, 1) * 100) : 100);
  $('#opac').disabled = !sels.length;
  const blurValue = one ? Math.max(0, Math.min(30, Number(one.o.blur) || 0)) : 0;
  setVal($('#objBlur'), blurValue); $('#objBlurVal').textContent = blurValue + ' px';
  $('#objBlur').disabled = !sels.length;
  $('#textToPaths').disabled=!textPathsSelection();
  $('#textPathsHint').textContent=typeof window.onionskynDesktop?.resolveSystemFont==='function'?'Uses matching installed fonts automatically. Each letter becomes a separate editable path.':'Requires the matching TTF/OTF font file. Each letter becomes a separate editable path.';
  $('#objInvis').checked = !!(one && one.o.invisMask);
  $('#objInvis').disabled = !one || one.o.kind !== 'path';
  for(const [id,key] of [['objMaskLower','maskLowerLayers'],['objMaskOutline','maskOutline']]){
    $('#'+id).checked=!!(one&&one.o[key]);
    $('#'+id).disabled=!one||one.o.kind!=='path'||!one.o.invisMask;
  }
  $$('[data-act]').forEach((b) => { b.disabled = ['group','ungroup'].includes(b.dataset.act)?!selectionActions[b.dataset.act]:!sels.length; });
  $('#uniqueSymbolActions').hidden=!(one&&one.o.kind==='clip');
  for(const button of $$('#uniqueSymbolActions button'))button.disabled=!uniqueSymbolSelection();
  refreshTransformFields();
  setVal($('#radius'), st.radius); setVal($('#smooth'), st.smooth);
  setVal($('#bsize'), st.bsize); setVal($('#bsizeR'), Math.min(200, st.bsize)); setVal($('#esize'), st.esize || 20); setVal($('#esizeR'), Math.min(200, st.esize || 20)); setVal($('#bshape'), st.bshape); $('#bpress').checked = !!st.bpress; $('#bmerge').checked = st.bmerge !== false; $('#bgap').value = st.bgap || 'small'; $('#ball').checked = !!st.ball; setVal($('#bangle'), st.bangle); setVal($('#bangleR'), st.bangle); setVal($('#bcolor'), st.bcolor); if (window.__angOff) window.__angOff(); fbSync();
  const l = curLayer(), kf = l && C.kfFor(l, S.frame), nx = kf && l.kfs[l.kfs.indexOf(kf) + 1];
  $('#tweenType').value = kf ? kf.tween : 'none';
  // V2.6: display controls only for a real Motion Tween span.
  { const active = !!(kf && kf.tween === 'motion' && nx);
    const box = $('#motionRotationBox'); box.style.display = active ? '' : 'none';
    const rot = active && kf.rot || {}, dir = rot.dir || 'short', turns = Math.max(0, Math.min(100, Math.floor(Number(rot.turns) || 0)));
    for (const [id, value] of [['rotCW', 'cw'], ['rotCCW', 'ccw']]) {
      const btn = $('#' + id), pressed = active && dir === value;
      btn.setAttribute('aria-pressed', String(pressed));
      btn.style.background = pressed ? 'var(--accent, #6755ed)' : '';
      btn.style.color = pressed ? '#fff' : '';
    }
    $('#rotModeLabel').textContent = dir === 'cw' ? 'Clockwise' : dir === 'ccw' ? 'Counterclockwise' : 'Shortest path';
    $('#rotTurnsLabel').textContent = 'Turns: ' + turns;
    $('#rotMinus').disabled = !active || turns === 0;
    $('#rotPlus').disabled = !active || turns >= 100;
  }
  $('#easeType').value = kf && kf.ease ? kf.ease.type : 'linear'; setVal($('#easeAmt'), kf && kf.ease ? kf.ease.amt : 50);
  drawEaseCurve();
  $('#tweenInfo').textContent = kf ? 'span ' + fnum(kf.f) + ' to ' + (nx ? fnum(nx.f) : 'end') : '';
  const d = S.doc;
  setVal($('#dlang'), d.lang === 'as1' ? 'as1' : 'js');
  { const sc = []; for (const l of d.layers) for (const k of l.kfs) if (k.scene) sc.push({ f: k.f, n: k.scene }); sc.sort((a, b) => a.f - b.f);
    const box = $('#dscenes'), key = sc.map((x) => x.f + ':' + x.n).join('|');
    $('#dscenesRow').style.display = sc.length > 1 ? '' : 'none';
    if (box.dataset.key !== key) { box.dataset.key = key; box.innerHTML = ''; for (const x of sc) { const b = document.createElement('button'); b.className = 'mbtn'; b.textContent = x.n; b.title = 'Go to frame ' + fnum(x.f); b.addEventListener('click', () => setFrame(x.f)); box.appendChild(b); } } }
  $('#stageOn').checked = !d.stageTransparent;
  $('#dbg').disabled = !!d.stageTransparent;
  setVal($('#dname'), d.name || 'My animation'); setVal($('#dw'), d.w); setVal($('#dh'), d.h); setVal($('#dfps'), d.fps); setVal($('#dframes'), d.frames); setVal($('#dbg'), /^#[0-9a-f]{6}$/i.test(d.bg) ? d.bg : '#ffffff'); setVal($('#pbg'), /^#[0-9a-f]{6}$/i.test(S.editBg || CSSV.pasteboard) ? (S.editBg || CSSV.pasteboard) : '#c9ced8');
  syncStyleUI();
  trackSelTab(sels); refreshAlignUI(sels.length); renderLibrary();
}
function syncStyleUI() {
  const st = S.style;
  setVal($('#swFill'), st.fill); setVal($('#swStroke'), st.stroke);
  $('#swFill').style.opacity = st.fillOn ? 1 : 0.35; $('#swStroke').style.opacity = st.strokeOn ? 1 : 0.35;
}
function syncOnionUI() {
  $('#onionOn').checked = S.onion.on; $('#pOnion').setAttribute('aria-pressed', String(S.onion.on));
  setVal($('#onionB'), S.onion.b); setVal($('#onionA'), S.onion.a);
  const pb = $('#opB'); if (pb) { setVal(pb, S.onion.b); setVal($('#opA'), S.onion.a);onionPinsUI(); }
  const pins=onionPins();$('#onionB').disabled=$('#onionA').disabled=!!pins.length&&!onionOwner()?.onionMixed;$('#pOnion').title='Onion skin'+(pins.length?' · '+pins.length+' pinned reference(s)':'');
}
/* the onion-skin pop-over: opens when onion skin is switched on, with the before/after counts right there */
function onionPopHide() { const p = $('#onionPop'); if (p) p.remove(); document.removeEventListener('pointerdown', onionPopAway, true); document.removeEventListener('keydown', onionPopKey, true); }
function onionPopAway(e) { const p = $('#onionPop'); if (p && !p.contains(e.target) && e.target !== $('#pOnion') && !e.target.closest('#pOnionOpt')) onionPopHide(); }
function onionPopKey(e) { if (e.key === 'Escape') onionPopHide(); }
function onionPopShow() {
  onionPopHide();
  let auto = true; try { auto = sessionPrefs.getItem('os_onionpop') !== '0'; } catch (_) {}
  const p = document.createElement('div');
  p.id = 'onionPop'; p.className = 'menu-pop'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-label', 'Onion skin');
  p.innerHTML = '<div class="op-h">Onion skin</div><p class="op-t">Pin exact reference frames from the timeline, wherever you are drawing. Colours adapt to the background, with contrast outlines.</p>'
    + '<div class="row"><span>Frames before</span><div class="ctl"><input type="number" id="opB" min="0" max="10"></div></div>'
    + '<div class="row"><span>Frames after</span><div class="ctl"><input type="number" id="opA" min="0" max="10"></div></div>'
    + '<div class="op-h" id="opCount"></div><div id="opPins"></div><button class="btn" id="opClear" type="button">Clear pinned references</button>'
    + '<label class="op-c"><input type="checkbox" id="opMixed"> Also show nearby frames</label>'
    + '<label class="op-c"><input type="checkbox" id="opGradients"> Preserve gradients</label>'
    + '<label class="op-c">Intensity <input type="range" min="10" max="200" id="opStrength" style="flex:1;min-width:0"></label>'
    + '<label class="op-c"><input type="checkbox" id="opAuto"> Show this when I turn onion skin on</label>'
    + '<div class="op-f"><button class="btn" id="opOff">' + (S.onion.on ? 'Turn off' : 'Turn on') + '</button><button class="btn primary" id="opDone">Done</button></div>';
  document.body.appendChild(p);
  const r = $('#pOnion').getBoundingClientRect();
  p.style.left = Math.max(8, Math.min(r.left, innerWidth - 270)) + 'px';
  p.style.bottom = (innerHeight - r.top + 8) + 'px';p.style.maxHeight=Math.max(100,r.top-24)+'px';p.style.overflowY='auto';
  setVal($('#opB'), S.onion.b); setVal($('#opA'), S.onion.a); $('#opAuto').checked = auto;
  $('#opB').addEventListener('input', (e) => { S.onion.b = clamp(parseInt(e.target.value, 10) || 0, 0, 10); syncOnionUI(); invalidate(); });
  $('#opA').addEventListener('input', (e) => { S.onion.a = clamp(parseInt(e.target.value, 10) || 0, 0, 10); syncOnionUI(); invalidate(); });
  $('#opGradients').checked=!!S.onion.gradients;
  $('#opGradients').onchange=e=>{S.onion.gradients=e.target.checked;invalidate();};
  $('#opStrength').value=Math.round((S.onion.strength??1)*100);
  $('#opStrength').oninput=e=>{S.onion.strength=+e.target.value/100;invalidate();};
  $('#opAuto').addEventListener('change', (e) => { try { sessionPrefs.setItem('os_onionpop', e.target.checked ? '1' : '0'); } catch (_) {} });
  $('#opMixed').addEventListener('change',e=>{pushUndo();onionOwner().onionMixed=e.target.checked;refreshAll();});
  $('#opClear').addEventListener('click',onionClearPins);onionPinsUI();
  $('#opDone').addEventListener('click', onionPopHide);
  $('#opOff').addEventListener('click', () => { S.onion.on = !S.onion.on; syncOnionUI(); invalidate(); onionPopHide(); });
  document.addEventListener('pointerdown', onionPopAway, true); document.addEventListener('keydown', onionPopKey, true);
}
function setOnion(v, fromBtn) {
  S.onion.on = v; syncOnionUI(); invalidate();
  if (!v) { onionPopHide(); return; }
  let auto = true; try { auto = sessionPrefs.getItem('os_onionpop') !== '0'; } catch (_) {}
  if (fromBtn && auto) onionPopShow();
}
function styleEdit(patch, fn) {
  Object.assign(S.style, patch);
  if(patch.fill&&patch.fillOn!==false)rememberDrawingColour(patch.fill);
  else if(patch.stroke&&patch.strokeOn!==false)rememberDrawingColour(patch.stroke);
  if (S.sel.length) {
    beginEditOnce();
    for (const lid of selLayerIds()) C.ensureEditable(getLayer(lid), S.frame);
    for (const s of S.sel) { const o = findEditable(s.lid, s.id); if (o) walkPaths(o, fn); }
    commit();
  } else syncStyleUI();
}
const trackFields=[
  ['size','Size',1,160],['spacing','Spacing',1,300],['stride','Stride',0,160],
  ['rotation','Turn °',-90,90],['offset','Offset',-300,300],['progress','Progress %',0,100]
];
function syncTracks(style){
  const box=$('#trackControls');
  box.hidden=!C.isTrack(style);
  if(box.hidden||!box.children.length)return;
  const t=C.trackSettings(style);
  $('#trackMark').setAttribute('d',C.tracks[style.dash]);
  $('#trackMark').setAttribute('fill',style.stroke||'currentColor');
  for(const [k] of trackFields){
    const slider=$('#track_'+k);
    slider.closest('.row').style.display=style.dash==='tyre'&&['stride','rotation'].includes(k)?'none':'';
    setVal(slider,t[k]);setVal($('#trackNum_'+k),Math.round(t[k]*100)/100);
  }
  $('#trackReverse').checked=t.reverse;
}
function bindTracks(){
  const group=document.createElement('optgroup');group.label='Footprints & tracks';
  for(const k of Object.keys(C.tracks))group.append(new Option(k==='tyre'?'Tyre tracks':k[0].toUpperCase()+k.slice(1),k));
  $('#dash').append(group);
  const box=$('#trackControls');
  box.innerHTML=trackFields.map(([k,label,min,max])=>
    '<div class="row"><span>'+label+'</span><div class="ctl">'+
    ['range','number'].map((type,i)=>'<input type="'+type+'" id="track'+(i?'Num':'')+'_'+k+'" min="'+min+'" max="'+max+'" step="1" aria-label="Track '+label+(i?' value':'')+'" style="'+(i?'width:54px':'min-width:0;flex:1')+'">').join('')+'</div></div>').join('')+
    '<div class="row"><svg width="28" height="28" viewBox="-54 -54 108 108" aria-hidden="true"><path id="trackMark"/></svg><label class="chk"><input type="checkbox" id="trackReverse"> Reverse</label></div>';
  function edit(k,v){
    styleEdit({track:{...S.style.track,[k]:v}},o=>{o.track={...o.track,[k]:v};});
    if(!S.sel.length)syncTracks(S.style);
  }
  for(const [k,label,min,max] of trackFields){
    for(const prefix of ['track_','trackNum_']){
      const input=$('#'+prefix+k);
      input.addEventListener(prefix==='track_'?'input':'change',()=>{
        if(Number.isFinite(input.valueAsNumber))edit(k,clamp(input.valueAsNumber,min,max));
        else refreshProps();
      });
    }
  }
  $('#trackReverse').onchange=e=>edit('reverse',e.target.checked);
}
function bindProps() {
  bindTracks();
  $('#gCopy').addEventListener('click', copyGradient);
  $('#gPaste').addEventListener('click', pasteGradient);
  const on = (sel, ev, fn) => $(sel).addEventListener(ev, fn);
  on('#fillOn', 'change', (e) => { const v = e.target.checked, c = $('#fillC').value; styleEdit({ fillOn: v, fill: c }, (p) => { p.fill = v ? c : null; if (v && p.fa == null) p.fa = 1; }); });
  on('#fillC', 'input', (e) => { const c = e.target.value; styleEdit({ fill: c, fillOn: true }, (p) => { p.fill = c; if (p.fa == null) p.fa = 1; }); });
  on('#fillC', 'input', (e) => { const c = e.target.value; styleEdit({ fill: c, fillOn: true }, (p) => { if (p.grad) p.grad.stops[0].c = c; }); });
  on('#fill2', 'input', (e) => { const c = e.target.value; styleEdit({ fill2: c }, (p) => { if (p.grad) p.grad.stops[p.grad.stops.length - 1].c = c; }); });
  on('#fillType', 'change', (e) => {
    const ty = e.target.value;
    styleEdit({ fillType: ty }, (p) => {
      if (p.kind !== 'path') return;
      if (ty === 'solid') { if (p.grad) p.kSavedGradient = JSON.parse(JSON.stringify(p.grad)); delete p.grad; return; }
      if (!p.fill) { p.fill = S.style.fill; p.fa = 1; }
      const c2 = $('#fill2').value || '#FFFFFF', old = p.grad || p.kSavedGradient;
      // Restore the prior gradient when switching Solid -> Linear/Radial.
      // Keep the stops and placement, changing only the requested type.
      if (old && old.m && old.stops) {
        p.grad = JSON.parse(JSON.stringify(old));
        p.grad.type = ty;
      } else {
        const g = makeGrad(ty, p.contours, p.fill, c2);
        if (!g) return;
        p.grad = g;
      }
      p.kSavedGradient = JSON.parse(JSON.stringify(p.grad));
    });
    refreshProps();
  });
  /* gradient stop list */
  const gsBox = $('#gstops');
  const gsEdit = (i, fn) => {
    let next;
    styleEdit({},p=>{
      const stops=p.grad?.stops,st=stops?.[i];if(!st)return;
      fn(st,p);
      stops.sort((a,b)=>a.o-b.o);
      next??=stops.indexOf(st);
      if(p.fill)p.fill=stops[0].c;
    });
    if(next!=null&&next!==i)selectColourPoint(next);
  };
  gsBox.addEventListener('input', (e) => {
    const row = e.target.closest('.gs'); if (!row) return; const i = +row.dataset.i, t = e.target;
    if (t.classList.contains('gc')) gsEdit(i, (st, p) => { st.c = t.value; if (i === 0) p.fill = t.value; });
    else if (t.classList.contains('ga')) gsEdit(i, (st) => { st.a = Math.max(0, Math.min(1, (+t.value || 0) / 100)); });
  });
  gsBox.addEventListener('change', (e) => {
    const row = e.target.closest('.gs'); if (!row || !e.target.classList.contains('go')) return;
    const i = +row.dataset.i, v = Math.max(0, Math.min(100, +e.target.value || 0)) / 100;
    gsEdit(i, (st) => { st.o = v; });
  });
  gsBox.addEventListener('click', (e) => {
    const b = e.target.closest('.gx'); if (!b) return; const i = +b.closest('.gs').dataset.i;
    kGradSelected=null;
    styleEdit({}, (p) => { if (p.grad && p.grad.stops.length > 2){p.grad.stops.splice(i,1);p.fill=p.grad.stops[0].c;} });
  });
  const strip=$('#gStrip'),popup=document.createElement('div');
  popup.id='gradientPopup';popup.hidden=true;
  popup.innerHTML='<div id="gradientSwatches"></div><div class="gsActions"><button type="button" class="btn" id="gradientSample">Pick colour</button><button type="button" class="btn primary">Done</button></div>';
  document.body.appendChild(popup);
  popup.lastChild.lastChild.onclick=hideGradientPopup;
  $('#gradientSample').onclick=()=>{
    gradientPicking=true;popup.style.visibility='hidden';
    toast('Tap the drawing to sample a colour');
  };
  document.addEventListener('pointerdown',e=>{
    if(gradientPicking){
      popup.style.visibility='';gradientPicking=false;
      if(e.target===stage){
        e.stopImmediatePropagation();e.preventDefault();
        try{
          popup.style.visibility='hidden';
          const hex=panelColourAt(e);if(hex)applyGradientSwatch(hex);
        }catch{toast('Could not sample that colour.');}
        finally{popup.style.visibility='';}
        return;
      }
    }
    if(!popup.hidden&&!popup.contains(e.target)&&!e.target.closest('#kColorLab'))hideGradientPopup();
  },true);
  document.addEventListener('keydown',e=>{if(!popup.hidden&&e.key==='Escape'&&!$('#kColorLab.on')){hideGradientPopup();e.stopImmediatePropagation();}},true);
  const fraction=e=>{const r=strip.getBoundingClientRect();return clamp((e.clientX-r.left)/r.width,0,1);};
  let sliding=null;
  strip.onpointerdown=e=>{
    if(e.button!==0)return;
    const b=e.target.closest('button');
    if(b)selectColourPoint(+b.dataset.i);
    else addColourPoint(fraction(e));
    strip.setPointerCapture(e.pointerId);sliding={id:e.pointerId,x:e.clientX};
  };
  strip.onpointermove=e=>{
    if(sliding?.id!==e.pointerId||Math.abs(e.clientX-sliding.x)<2&&!sliding.drag)return;
    sliding.drag=true;gsEdit(gsIndex,s=>s.o=fraction(e));
  };
  strip.onlostpointercapture=()=>{sliding=null;};
  strip.onclick=e=>{if(!e.detail&&e.target.matches('button'))selectColourPoint(+e.target.dataset.i);};
  // Feed slider gestures to the same take recorder as on-stage handles.
  let rangePass=null;
  gsBox.addEventListener('pointerdown',e=>{
    if(!REC.armed||e.target.type!=='range'||S.drag||rangePass)return;
    const one=singleSel();
    if(!one?.o.grad||!one.o.grad.stops[gsIndex])return;
    const opacity=e.target.closest('.gsLine').querySelector('.ga');
    rangePass={pointer:e.pointerId,input:e.target,type:'grad',id:one.id,lid:one.lid,
      i:gsIndex,part:opacity?'opacity':'s',touch:e.pointerType==='touch',start:{x:0,y:0}};
    e.target.setPointerCapture(e.pointerId);
  });
  const endRange=e=>{
    if(!rangePass||rangePass.pointer!==e.pointerId)return;
    if(REC.drag===rangePass){
      if(rangePass.touch)REC.held=false;
      recordFinishDrag();refreshProps();
    }
    rangePass=null;
  };
  for(const name of ['pointerup','pointercancel','lostpointercapture'])gsBox.addEventListener(name,endRange);
  window.addEventListener('blur',()=>{rangePass=null;});
  gsBox.addEventListener('input',e=>{
    if(e.target.type!=='range')return;
    const opacity=e.target.closest('.gsLine').querySelector('.ga'),value=+e.target.value/100;
    if(REC.armed&&rangePass?.input===e.target){
      const d=rangePass;
      if(S.drag&&S.drag!==d)return;
      S.drag=d;
      if(!recordPrepareDrag(d,null)){S.drag=null;return;}
      const stops=REC.live.grad.stops;
      if(opacity)stops[d.i].a=value;
      else stops[d.i].o=clamp(value,stops[d.i-1]?.o??0,stops[d.i+1]?.o??1);
      d.started=true;
      if(d.touch)REC.held=true;
      if(REC.held)recordBegin();
      gsSync();invalidate();return;
    }
    gsEdit(gsIndex,s=>s[opacity?'a':'o']=value);
  });
  function addColourPoint(pos){
    let index;
    styleEdit({},p=>{
      if(!p.grad)return;
      const s=p.grad.stops.sort((a,b)=>a.o-b.o);
      let t=pos;
      if(t==null){
        let gap=-1;
        for(let i=1;i<s.length;i++)if(s[i].o-s[i-1].o>gap){gap=s[i].o-s[i-1].o;t=s[i-1].o+gap/2;}
      }
      const point={o:t,...gradColorAt(s,t)};
      s.push(point);s.sort((a,b)=>a.o-b.o);index??=s.indexOf(point);
    });
    if(index!=null)selectColourPoint(index);
  }
  on('#gAdd','click',()=>addColourPoint());
  on('#gReverse','click',()=>{
    styleEdit({},p=>{
      if(!p.grad)return;
      const stops=p.grad.stops;
      for(const s of stops)s.o=1-s.o;
      stops.reverse().sort((a,b)=>a.o-b.o);p.fill=stops[0].c;
    });
    selectColourPoint(0);
  });
  on('#gEdit', 'change', (e) => { S.style.gradEdit = e.target.checked; if(e.target.checked)setTool('gradient'); invalidate(); });
  const textEdit = (patch, tpatch) => {
    Object.assign(S.style, patch);
    const sel = S.sel.map((s) => ({ s, o: null }));
    const has = S.sel.some((s) => { const o = findEval(s.lid, s.id); return o && o.kind === 'text'; });
    if (!has) return;
    beginEditOnce();
    for (const lid of selLayerIds()) C.ensureEditable(getLayer(lid), S.frame);
    for (const s of S.sel) { const o = findEditable(s.lid, s.id); if (o && o.kind === 'text') { if (tpatch.c) o.fill=tpatch.c; if (tpatch.align) o.align = tpatch.align; const rp = Object.assign({}, tpatch); delete rp.align; o.runs.forEach((r) => Object.assign(r, rp)); } }
    commit();
  };
  on('#textToPaths','click',openTextPaths);
  on('#tColour','input',e=>{
    const c=e.target.value;
    $('#tAuto').checked=false;
    textEdit({fill:c,fillOn:true,textAuto:false},{c});syncStyleUI();
  });
  on('#tAuto','change',e=>{
    S.style.textAuto=e.target.checked;
    refreshProps();
  });
  on('#tFont', 'change', (e) => textEdit({ font: e.target.value }, { font: e.target.value }));
  on('#tSize', 'input', (e) => { const v = clamp(parseFloat(e.target.value) || 0, 1, 600); if (e.target.value) textEdit({ size: v }, { size: v }); });
  on('#tBold', 'change', (e) => textEdit({ bold: e.target.checked }, { b: e.target.checked }));
  on('#tItalic', 'change', (e) => textEdit({ italic: e.target.checked }, { i: e.target.checked }));
  on('#tAlign', 'change', (e) => textEdit({ align: e.target.value }, { align: e.target.value }));
  on('#fillA', 'input', (e) => { const a = e.target.value / 100; styleEdit({ fa: a }, (p) => { p.fa = a; }); });
  on('#strokeOn', 'change', (e) => { const v = e.target.checked, c = $('#strokeC').value; styleEdit({ strokeOn: v, stroke: c }, (p) => { p.stroke = v ? c : null; if (v && !(p.sw > 0)) p.sw = S.style.sw || 2; if (v && p.sa == null) p.sa = 1; }); });
  on('#strokeC', 'input', (e) => { const c = e.target.value; styleEdit({ stroke: c, strokeOn: true }, (p) => { p.stroke = c; if (!(p.sw > 0)) p.sw = S.style.sw || 2; }); });
  on('#strokeA', 'input', (e) => { const a = e.target.value / 100; styleEdit({ sa: a }, (p) => { p.sa = a; }); });
  for (const selector of ['#sw', '#swValue']) on(selector, 'input', (e) => { if(e.target.value === '') return; const v = clamp(parseFloat(e.target.value) || 0, 0, 200); styleEdit({ sw: v }, (p) => { p.sw = v; }); setVal($(selector === '#sw' ? '#swValue' : '#sw'), v); });
  on('#cap', 'change', (e) => { const v = e.target.value; styleEdit({ cap: v }, (p) => { p.cap = v; }); });
  on('#join', 'change', (e) => { const v = e.target.value; styleEdit({ join: v }, (p) => { p.join = v; }); });
  on('#dash', 'change', (e) => { const v = e.target.value; styleEdit({ dash: v }, (p) => { p.dash = v; }); refreshProps(); });
  on('#swFill', 'input', (e) => { const c = e.target.value; styleEdit({ fill: c, fillOn: true }, (p) => { p.fill = c; if (p.fa == null) p.fa = 1; }); refreshProps(); });
  on('#swStroke', 'input', (e) => { const c = e.target.value; styleEdit({ stroke: c, strokeOn: true }, (p) => { p.stroke = c; if (!(p.sw > 0)) p.sw = S.style.sw || 2; }); refreshProps(); });
  on('#objInvis', 'change', (e) => {
    const one = selEval();
    if (one.length !== 1 || one[0].o.kind !== 'path') return;
    beginEditOnce();
    C.ensureEditable(getLayer(one[0].lid), S.frame);
    const obj = findEditable(one[0].lid, one[0].o.id);
    if (obj) obj.invisMask = e.target.checked;
    commit();refreshProps();
  });
  for(const [id,key] of [['objMaskLower','maskLowerLayers'],['objMaskOutline','maskOutline']])on('#'+id,'change',e=>{
    const selected=selEval();if(selected.length!==1||!selected[0].o.invisMask)return;
    beginEditOnce();C.ensureEditable(getLayer(selected[0].lid),S.frame);
    const obj=findEditable(selected[0].lid,selected[0].o.id);if(obj)obj[key]=e.target.checked;
    commit();refreshProps();
  });
  on('#objBlur', 'input', (e) => {
    const v = Math.max(0, Math.min(30, Number(e.target.value) || 0));
    $('#objBlurVal').textContent = v + ' px';
    beginEditOnce();
    for (const lid of selLayerIds()) C.ensureEditable(getLayer(lid), S.frame);
    for (const s of S.sel) { const o = findEditable(s.lid, s.id); if (o) o.blur = v; }
    commit();
  });
  on('#opac', 'input', (e) => {
    const v = e.target.value / 100;
    beginEditOnce();
    for (const lid of selLayerIds()) C.ensureEditable(getLayer(lid), S.frame);
    for (const s of S.sel) { const o = findEditable(s.lid, s.id); if (o) o.op = v; }
    commit();
  });
  const xf = (field) => (e) => {
    const val = parseFloat(e.target.value);
    const one = singleSel();
    if (!one || !isFinite(val)) return;
    beginEditOnce();
    C.ensureEditable(getLayer(one.lid), S.frame);
    const o = findEditable(one.lid, one.id);
    if (!o) return;
    const lb = localBounds(o);
    if (!lb) return;
    const cx = (lb.x0 + lb.x1) / 2, cy = (lb.y0 + lb.y1) / 2;
    const Cw = mapply(matOf(o.t), cx, cy);
    if (field === 'tx' || field === 'ty') {
      const wb = worldBounds(o);
      if (field === 'tx') o.t.x += val - (wb.x0 + wb.x1) / 2; else o.t.y += val - (wb.y0 + wb.y1) / 2;
    } else {
      if (field === 'tw' && lb.x1 - lb.x0 > 1e-6 && val > 0) o.t.sx = (o.t.sx < 0 ? -1 : 1) * val / (lb.x1 - lb.x0);
      if (field === 'th' && lb.y1 - lb.y0 > 1e-6 && val > 0) o.t.sy = (o.t.sy < 0 ? -1 : 1) * val / (lb.y1 - lb.y0);
      if (field === 'tr') o.t.r = val;
      if(field==='tw'||field==='th')resizeShapeCorners(o);
      const r = o.t.r * Math.PI / 180, c = Math.cos(r), s = Math.sin(r);
      o.t.x = Cw[0] - (c * o.t.sx * cx - s * o.t.sy * cy);
      o.t.y = Cw[1] - (s * o.t.sx * cx + c * o.t.sy * cy);
    }
    invalidate(); clearTimeout(saveTimer); saveTimer = 0;
  };
  for (const id of ['tx', 'ty', 'tw', 'th', 'tr']) on('#' + id, 'input', xf(id));
  $$('[data-act]').forEach((b) => b.addEventListener('click', () => arrange(b.dataset.act)));
  on('#radius', 'input', (e) => { S.style.radius = clamp(parseFloat(e.target.value) || 0, 0, 500); });
  on('#smooth', 'input', (e) => { S.style.smooth = +e.target.value; });
  $('#bshape').innerHTML = BRUSH_SHAPES.map((x) => '<option value="' + x[0] + '">' + x[1] + '</option>').join('');
  const setBSize = (v) => { S.style.bsize = clamp(Math.round(v) || 1, 1, 500); setVal($('#bsize'), S.style.bsize); setVal($('#bsizeR'), Math.min(200, S.style.bsize)); invalidate(); };
  on('#bsizeR', 'input', (e) => setBSize(+e.target.value)); on('#bsize', 'input', (e) => { if (e.target.value !== '') setBSize(+e.target.value); });
  const angOff = () => { const off = S.style.bshape === 'round'; $('#bangle').disabled = off; $('#bangleR').disabled = off; };
  on('#bshape', 'change', (e) => { S.style.bshape = e.target.value; angOff(); invalidate(); });
  const setBAng = (v) => { S.style.bangle = clamp(Math.round(v) || 0, 0, 180); setVal($('#bangle'), S.style.bangle); setVal($('#bangleR'), S.style.bangle); invalidate(); };
  on('#bangleR', 'input', (e) => setBAng(+e.target.value)); on('#bangle', 'input', (e) => { if (e.target.value !== '') setBAng(+e.target.value); });
  on('#bcolor', 'input', (e) => { rememberDrawingColour(e.target.value); invalidate(); });
  window.__angOff = angOff;
  on('#bpress', 'change', (e) => { S.style.bpress = e.target.checked; });
  on('#bmerge', 'change', (e) => { S.style.bmerge = e.target.checked; });
  on('#bgap', 'change', (e) => { S.style.bgap = e.target.value; });
  on('#ball', 'change', (e) => { S.style.ball = e.target.checked; });
  window.__setBSize = setBSize;
  const setESize = (v) => { S.style.esize = clamp(Math.round(v) || 1, 1, 500); setVal($('#esize'), S.style.esize); setVal($('#esizeR'), Math.min(200, S.style.esize)); invalidate(); };
  on('#esizeR', 'input', (e) => setESize(+e.target.value)); on('#esize', 'input', (e) => { if (e.target.value !== '') setESize(+e.target.value); });
  window.__setESize = setESize;
  on('#tweenType', 'change', (e) => frameAction(e.target.value === 'none' ? 'notween' : e.target.value));
  // V2.6: one undoable change per click, with mutually exclusive toggle directions.
  const editMotionRotation = (direction, increment) => {
    const layer = curLayer(), kf = layer && C.kfFor(layer, S.frame);
    if (!kf || kf.tween !== 'motion' || !layer.kfs[layer.kfs.indexOf(kf) + 1]) return;
    const rot = kf.rot || { dir: 'short', turns: 0 };
    const dir = direction ? (rot.dir === direction ? 'short' : direction) : (rot.dir || 'short');
    const turns = Math.max(0, Math.min(100, Math.floor(Number(rot.turns) || 0) + (increment || 0)));
    if (dir === (rot.dir || 'short') && turns === (rot.turns || 0)) return;
    pushUndo(); kf.rot = { dir, turns, ...(kf.rot?.sharedPivots?{sharedPivots:clone(kf.rot.sharedPivots)}:{}) }; commit(); refreshProps();
  };
  on('#rotCW', 'click', () => editMotionRotation('cw', 0));
  on('#rotCCW', 'click', () => editMotionRotation('ccw', 0));
  on('#rotPlus', 'click', () => editMotionRotation(null, 1));
  on('#rotMinus', 'click', () => editMotionRotation(null, -1));
  const easeEdit = () => {
    const l = curLayer(), kf = l && C.kfFor(l, S.frame);
    if (!kf) return;
    beginEditOnce();
    const type = $('#easeType').value;
    kf.ease = type === 'bezier' ? { type, amt: 50, p: (kf.ease && kf.ease.p) || bezFor(kf.ease) } : { type, amt: +$('#easeAmt').value };
    commit();
  };
  on('#easeType', 'change', easeEdit); on('#easeAmt', 'input', easeEdit);
  on('#dname', 'input', (e) => { beginEditOnce(); S.doc.name = e.target.value.slice(0, 60); invalidate(); clearTimeout(saveTimer); saveTimer = 0; });
  const docNum = (id, key, lo, hi) => on('#' + id, 'change', (e) => {
    let v = Math.round(parseFloat(e.target.value));
    if (!isFinite(v)) { refreshProps(); return; }
    v = clamp(v, lo, hi);
    if (key === 'frames') {
      const mk = Math.max(...S.doc.layers.map((l) => l.kfs[l.kfs.length - 1].f)) + 1;
      if (v < mk) { v = mk; toast('Frames can’t go below the last keyframe (' + mk + ').'); }
    }
    pushUndo(); S.doc[key] = v;
    if (S.frame >= S.doc.frames) S.frame = S.doc.frames - 1;
    refreshAll(); if (key === 'w' || key === 'h') fitView();
  });
  docNum('dw', 'w', 8, 4096); docNum('dh', 'h', 8, 4096); docNum('dfps', 'fps', 1, 120); docNum('dframes', 'frames', 1, 900);
  function setStageSize(w, h) {
    if (S.doc.w !== w || S.doc.h !== h) {
      pushUndo();
      Object.assign(S.doc, { w, h });
      refreshAll();
    }
    fitView();
  }
  on('#camRatio','click',()=>setStageSize(1280,800));
  on('#dHD', 'click', () => setStageSize(1920, 1080));
  on('#dOriginal', 'click', () => setStageSize(640, 360));
  on('#dSprite', 'click', () => {
    const sizes = [8,16,20,24,32,40,48,64,80,96,128,160,192,256,320,384,512,1024];
    const body = openModal('Sprite Sheeter',
      '<p class="hint">Choose a square stage in pixels. Artwork keeps its size and position.</p>' +
      '<div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px">' +
      sizes.map(n => '<button class="btn" data-side="' + n + '">' + n + ' × ' + n + '</button>').join('') +
      '</div><p><label><input id="spriteGrid" type="checkbox" checked> Use centered 8 px grid</label></p>', [{label:'Cancel'}]);
    for (const btn of body.querySelectorAll('[data-side]')) btn.onclick = () => {
      if ($('#spriteGrid').checked) {
        Object.assign(GRID,{unit:'px',px:8,origin:'center',visible:true,axes:true});
        gridSave();gridSync();
      }
      closeModal();
      setStageSize(+btn.dataset.side, +btn.dataset.side);
    };
  });
  on('#stageOn', 'change', e => {
    pushUndo();
    S.doc.stageTransparent = !e.target.checked;
    if (!XS) XS = loadXS();
    for (const key of ['img','seq','sheet']) XS[key].transp = S.doc.stageTransparent;
    refreshAll();
  });
  try { const v = sessionPrefs.getItem('os_pbg'); if (/^#[0-9a-f]{6}$/i.test(v || '')) S.editBg = v; } catch (_) {}
  on('#pbg', 'input', (e) => { S.editBg = e.target.value; try { sessionPrefs.setItem('os_pbg', S.editBg); } catch (_) {} invalidate(); });
  on('#pbgReset', 'click', () => { S.editBg = ''; try { sessionPrefs.removeItem('os_pbg'); } catch (_) {} refreshProps(); invalidate(); });
  on('#dbg', 'input', (e) => { beginEditOnce(); S.doc.bg = e.target.value; commit(); });
  on('#onionOn', 'change', (e) => setOnion(e.target.checked, false));
  on('#pOnion', 'click', () => setOnion(!S.onion.on, true));
  on('#pOnionOpt', 'click', () => { if ($('#onionPop')) onionPopHide(); else onionPopShow(); });
  on('#pOnion', 'contextmenu', (e) => { e.preventDefault(); onionPopShow(); });
  on('#onionB', 'input', (e) => { S.onion.b = clamp(parseInt(e.target.value, 10) || 0, 0, 10); syncOnionUI(); invalidate(); });
  on('#onionA', 'input', (e) => { S.onion.a = clamp(parseInt(e.target.value, 10) || 0, 0, 10); syncOnionUI(); invalidate(); });
}

/* ---------- easing curve editor ---------- */
const EASE_PRESETS = [['Linear', [0, 0, 1, 1]], ['Ease', [0.25, 0.1, 0.25, 1]], ['Ease in', [0.42, 0, 1, 1]], ['Ease out', [0, 0, 0.58, 1]], ['Ease in-out', [0.42, 0, 0.58, 1]], ['Sine in-out', [0.37, 0, 0.63, 1]], ['Cubic out', [0.215, 0.61, 0.355, 1]], ['Expo out', [0.16, 1, 0.3, 1]], ['Snap', [0.8, 0, 0.2, 1]], ['Back in', [0.6, -0.28, 0.735, 0.045]], ['Back out', [0.175, 0.885, 0.32, 1.275]], ['Back in-out', [0.68, -0.55, 0.265, 1.55]]];
function bezFor(e) {
  if (!e) return [0.25, 0.1, 0.25, 1];
  if (e.p) return e.p.slice();
  const k = 1 + clamp(e.amt == null ? 50 : e.amt, 0, 100) / 100 * 3;
  if (e.type === 'in') return [0.3 + 0.2 * (k - 1) / 3, 0, 1, 1].map((v, i) => (i === 0 ? +Math.min(0.75, 0.2 + (k - 1) * 0.18).toFixed(2) : v));
  if (e.type === 'out') return [0, 0, +Math.max(0.25, 0.8 - (k - 1) * 0.18).toFixed(2), 1];
  if (e.type === 'inout') return [+Math.min(0.7, 0.2 + (k - 1) * 0.15).toFixed(2), 0, +Math.max(0.3, 0.8 - (k - 1) * 0.15).toFixed(2), 1];
  if (e.type === 'linear' || !e.type) return [0, 0, 1, 1];
  return [0.25, 0.1, 0.25, 1];
}
const EZ = { w: 260, h: 180, pad: 22, lo: -0.6, hi: 1.6, drag: -1 };
const ezX = (x) => EZ.pad + x * (EZ.w - 2 * EZ.pad);
const ezY = (y) => EZ.h - EZ.pad - (y - EZ.lo) / (EZ.hi - EZ.lo) * (EZ.h - 2 * EZ.pad);
const ezInvX = (px) => (px - EZ.pad) / (EZ.w - 2 * EZ.pad);
const ezInvY = (py) => EZ.lo + (EZ.h - EZ.pad - py) / (EZ.h - 2 * EZ.pad) * (EZ.hi - EZ.lo);
function drawEaseCurve() {
  const cv = $('#easeCv'); if (!cv) return;
  const l = curLayer(), kf = l && C.kfFor(l, S.frame), on = !!(kf && kf.tween && kf.tween !== 'none');
  $('#easeBox').style.display = on ? '' : 'none';
  if (!on) return;
  const e = kf.ease || { type: 'linear' }, isB = e.type === 'bezier';
  $('#easeAmtRow').style.display = isB ? 'none' : '';
  const q = isB && e.p ? e.p : bezFor(e), ctx = cv.getContext('2d'), cs = getComputedStyle(document.documentElement);
  const acc = cs.getPropertyValue('--accent').trim() || '#3F5BFF', mut = cs.getPropertyValue('--mut').trim() || '#888', line = cs.getPropertyValue('--line').trim() || '#ccc';
  ctx.clearRect(0, 0, EZ.w, EZ.h);
  ctx.lineWidth = 1; ctx.strokeStyle = line; ctx.setLineDash([3, 3]);
  for (const y of [0, 1]) { ctx.beginPath(); ctx.moveTo(ezX(0), ezY(y)); ctx.lineTo(ezX(1), ezY(y)); ctx.stroke(); }
  for (const x of [0, 1]) { ctx.beginPath(); ctx.moveTo(ezX(x), ezY(0)); ctx.lineTo(ezX(x), ezY(1)); ctx.stroke(); }
  ctx.setLineDash([]);
  if (isB) { ctx.strokeStyle = mut; ctx.beginPath(); ctx.moveTo(ezX(0), ezY(0)); ctx.lineTo(ezX(q[0]), ezY(q[1])); ctx.moveTo(ezX(1), ezY(1)); ctx.lineTo(ezX(q[2]), ezY(q[3])); ctx.stroke(); }
  ctx.strokeStyle = acc; ctx.lineWidth = 2.5; ctx.beginPath();
  for (let i = 0; i <= 80; i++) { const t = i / 80, v = isB ? C.bezierEase(t, q[0], q[1], q[2], q[3]) : C.ease(e.type, e.amt, t); i ? ctx.lineTo(ezX(t), ezY(v)) : ctx.moveTo(ezX(t), ezY(v)); }
  ctx.stroke();
  if (isB) for (const [i, x, y] of [[0, q[0], q[1]], [1, q[2], q[3]]]) { ctx.fillStyle = acc; ctx.beginPath(); ctx.arc(ezX(x), ezY(y), 6, 0, 7); ctx.fill(); ctx.strokeStyle = '#fff'; ctx.lineWidth = 1.5; ctx.stroke(); }
  for (let i = 0; i < 4; i++) setVal($('#bz' + i), q[i]);
  const ps = $('#easePreset'); if (!ps.options.length) { ps.innerHTML = '<option value="">Presets…</option>' + EASE_PRESETS.map((x, i) => '<option value="' + i + '">' + x[0] + '</option>').join(''); }
  $('#easeHint').textContent = isB ? 'cubic-bezier(' + q.map((v) => +(+v).toFixed(2)).join(', ') + ') · drag the dots, or type values.' : 'Drag the curve handles (or pick a preset) to turn this into a custom curve.';
}
function setBez(q) {
  const l = curLayer(), kf = l && C.kfFor(l, S.frame);
  if (!kf) return;
  beginEditOnce();
  kf.ease = { type: 'bezier', amt: 50, p: [clamp(q[0], 0, 1), clamp(q[1], -1, 2), clamp(q[2], 0, 1), clamp(q[3], -1, 2)].map((v) => Math.round(v * 1000) / 1000) };
  commit();
}
function bindEase() {
  const cv = $('#easeCv'), pos = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) * EZ.w / r.width, (e.clientY - r.top) * EZ.h / r.height]; };
  cv.addEventListener('pointerdown', (e) => {
    const l = curLayer(), kf = l && C.kfFor(l, S.frame); if (!kf) return;
    const q = kf.ease && kf.ease.type === 'bezier' && kf.ease.p ? kf.ease.p : bezFor(kf.ease), [px, py] = pos(e);
    const d0 = Math.hypot(px - ezX(q[0]), py - ezY(q[1])), d1 = Math.hypot(px - ezX(q[2]), py - ezY(q[3]));
    if (Math.min(d0, d1) > 16) return;
    cv.setPointerCapture(e.pointerId); EZ.drag = d0 <= d1 ? 0 : 1;
    if (!(kf.ease && kf.ease.type === 'bezier')) setBez(q);
  });
  cv.addEventListener('pointermove', (e) => {
    if (EZ.drag < 0) return;
    const l = curLayer(), kf = l && C.kfFor(l, S.frame); if (!kf || !kf.ease || !kf.ease.p) return;
    const [px, py] = pos(e), q = kf.ease.p.slice();
    q[EZ.drag * 2] = ezInvX(px); q[EZ.drag * 2 + 1] = ezInvY(py);
    setBez(q);
  });
  const up = () => { EZ.drag = -1; };
  cv.addEventListener('pointerup', up); cv.addEventListener('pointercancel', up);
  for (let i = 0; i < 4; i++) $('#bz' + i).addEventListener('input', () => { const q = [0, 1, 2, 3].map((j) => parseFloat($('#bz' + j).value)); if (q.every((v) => isFinite(v))) setBez(q); });
  $('#easePreset').addEventListener('change', (e) => { if (e.target.value !== '') setBez(EASE_PRESETS[+e.target.value][1]); e.target.value = ''; });
}

/* ---------- arrange / group / clipboard ---------- */
function editableSel() {
  const out = [];
  for (const lid of selLayerIds()) {
    const l = getLayer(lid);
    if (!l || l.locked) continue;
    const kf = C.ensureEditable(l, S.frame);
    for(const q of S.sel.filter(q=>q.lid===lid&&!editorObjectHidden(q.lid,q.id)))findEditable(lid,q.id);
    out.push({ l, kf, ids: S.sel.filter((s) => s.lid === lid&&!editorObjectHidden(s.lid,s.id)).map((s) => s.id) });
  }
  return out;
}
function arrange(act) {
  if (act === 'edit') { const one = singleSel(); if (one && one.o.kind === 'clip') enterSym(one.o.sym); else toast('Select an imported symbol first.'); return; }
  if (act === 'group') return groupSel();
  if (act === 'ungroup') return ungroupSel();
  if (act === 'dup') return duplicateSel();
  if (act === 'dup-unique' || act === 'dup-nested') return duplicateUniqueSymbol(act === 'dup-nested');
  if (act === 'del') return deleteSel();
  if (!S.sel.length) return;
  pushUndo();
  for (const { kf, ids } of editableSel()) {
    const set = new Set(ids), objs = kf.objs;
    if (act === 'front') kf.objs = objs.filter((o) => !set.has(o.id)).concat(objs.filter((o) => set.has(o.id)));
    else if (act === 'back') kf.objs = objs.filter((o) => set.has(o.id)).concat(objs.filter((o) => !set.has(o.id)));
    else if (act === 'forward') { for (let i = objs.length - 2; i >= 0; i--) if (set.has(objs[i].id) && !set.has(objs[i + 1].id)) [objs[i], objs[i + 1]] = [objs[i + 1], objs[i]]; }
    else if (act === 'backward') { for (let i = 1; i < objs.length; i++) if (set.has(objs[i].id) && !set.has(objs[i - 1].id)) [objs[i], objs[i - 1]] = [objs[i - 1], objs[i]]; }
  }
  commit();
}
function groupSel() {
  if(!refreshSelectionActions(selEval()).group)return;
  const lids = selLayerIds();
  const l = getLayer(lids[0]);
  if (l.locked) return;
  pushUndo();
  const kf = C.ensureEditable(l, S.frame);
  const objs = kf.objs.filter((o) => S.sel.some((s) => s.id === o.id));
  if (objs.length < 2) { H.stack.pop(); return; }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const o of objs) { const b = worldBounds(o); if (b) { x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1); } }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  const g = { id: uid(), kind: 'group', children: [], op: 1, t: { x: cx, y: cy, sx: 1, sy: 1, r: 0 } };
  const top = Math.max(...objs.map((o) => kf.objs.indexOf(o)));
  for (const o of objs) { o.t.x -= cx; o.t.y -= cy; g.children.push(o); }
  kf.objs = kf.objs.filter((o) => !objs.includes(o));
  kf.objs.splice(Math.min(top - objs.length + 1, kf.objs.length), 0, g);
  S.sel = [{ lid: l.id, id: g.id }];
  commit(); updateHistoryButtons();
}
function ungroupSel() {
  if(!refreshSelectionActions(selEval()).ungroup)return;
  const groups = selEval().filter((s) => s.o.kind === 'group');
  if (!groups.length) return;
  pushUndo();
  const newSel = [],copies=new Map();
  for (const lid of new Set(groups.map((g) => g.lid))) {
    const l = getLayer(lid);
    if (l.locked) continue;
    const kf = C.ensureEditable(l, S.frame);
    for (const gs of groups.filter((g) => g.lid === lid)) {
      const idx = kf.objs.findIndex((o) => o.id === gs.id);
      if (idx < 0) continue;
      const g = kf.objs[idx], kids = [];
      const bind=g.sbind;
      // Compose in the joint's local frame, even when the stored group
      // transform predates the current pose. Preserve bone vs node binding.
      const parent=matOf(bind ? {...g.t,x:bind.lx,y:bind.ly,r:bind.lr} : g.t);
      for (const c of g.children) {
        C.setObjMatrix(c, mmul(parent, matOf(c.t)));
        if(bind){
          c.sbind={...bind,lx:c.t.x,ly:c.t.y,lr:c.t.r};
          const pose=gs.o.t, angle=(pose.r-bind.lr)*Math.PI/180;
          const dx=c.t.x-bind.lx,dy=c.t.y-bind.ly;
          c.t={...c.t,x:pose.x+dx*Math.cos(angle)-dy*Math.sin(angle),
            y:pose.y+dx*Math.sin(angle)+dy*Math.cos(angle),r:pose.r-bind.lr+c.t.r};
        }
        c.op = C.nz(c.op, 1) * C.nz(g.op, 1);copies.set(c.id,c);c.id = uid();
        kids.push(c); newSel.push({ lid, id: c.id });
      }
      kf.objs.splice(idx, 1, ...kids);
    }
  }
  separateSmartCopies(copies);
  for(const c of copies.values())for(const b of c.nodePins||[])if(copies.has(b.to))b.to=copies.get(b.to).id;
  for(const c of copies.values())if(c.sbind&&copies.has(c.sbind.to))c.sbind.to=copies.get(c.sbind.to).id;
  for(const c of copies.values())if(c.skin&&copies.has(c.skin.to))c.skin.to=copies.get(c.skin.to).id;
  S.sel = newSel; commit();
}
function uniqueSymbolSelection(){
  const one=singleSel(),layer=one&&getLayer(one.lid);
  return one&&one.o.kind==='clip'&&Object.hasOwn(S.doc.lib,one.o.sym)&&layer?.visible&&!layer.locked&&!REC.armed?one:null;
}
function uniqueSymbolPlan(root,nested){
  const names=new Map(),definitions=new Map(),occupied=new Set(Object.keys(S.doc.lib));
  const pending=[root];
  // Reserve every name before remapping. Shared children and recursive references
  // therefore point to exactly one copied definition, without recursive cloning.
  while(pending.length){
    const name=pending.shift();if(names.has(name)||!Object.hasOwn(S.doc.lib,name))continue;
    const base=name+' copy';let fresh=base,index=2;while(occupied.has(fresh))fresh=base+' '+index++;
    occupied.add(fresh);names.set(name,fresh);
    const definition=clone(S.doc.lib[name]);
    const active=S.edit.findIndex(e=>e.sym===name);
    if(active>=0)definition.frames=active+1<S.edit.length?S.edit[active+1].frames:S.doc.frames;
    definitions.set(name,definition);
    if(nested)walkTransfer(definition,o=>{if(o.kind==='clip'&&typeof o.sym==='string'&&!names.has(o.sym))pending.push(o.sym);});
  }
  if(nested)for(const definition of definitions.values())walkTransfer(definition,o=>{
    if(o.kind==='clip'&&names.has(o.sym))o.sym=names.get(o.sym);
  });
  return {names,definitions};
}
function duplicateUniqueSymbol(nested){
  const one=uniqueSymbolSelection();if(!one)return;
  const plan=uniqueSymbolPlan(one.o.sym,nested);
  if(!plan.definitions.size)return;
  pushUndo();
  const layer=getLayer(one.lid),keyframe=C.ensureEditable(layer,S.frame),at=keyframe.objs.findIndex(o=>o.id===one.id);
  const copy=clone(keyframe.objs[at]);copy.id=uid();copy.sym=plan.names.get(one.o.sym);
  for(const [name,definition] of plan.definitions)S.doc.lib[plan.names.get(name)]=definition;
  keyframe.objs.splice(at+1,0,copy);S.sel=[{lid:one.lid,id:copy.id}];
  S.nodeSel=null;S.kNodeSelection=[];S.multiNodeRefs=[];
  C.setLib(S.doc.lib);commit();refreshAll();renderLibrary(true);
  toast(nested?'Duplicated symbol with '+plan.definitions.size+' independent symbol definition(s).':'Duplicated as an independent symbol. Nested symbols remain shared.');
}
function separateSmartCopies(copies) {
  const ids=new Map();
  function visit(o){
    const st=o.smartStroke;
    if(st){
      if(!ids.has(st.id))ids.set(st.id,uid());
      st.id=ids.get(st.id);
    }
    if(o.kind==='group')o.children.forEach(visit);
  }
  copies.forEach(visit);
}
function duplicateSel() {
  if (!S.sel.length) return;
  pushUndo();
  const newSel = [],copies=new Map();
  for (const { l, kf, ids } of editableSel()) {
    for (const id of ids) {
      const i = kf.objs.findIndex((o) => o.id === id);
      if (i < 0) continue;
      const c = clone(kf.objs[i]); // Izveido precīzu oriģinālā objekta kopiju
		c.id = uid(); copies.set(id,c); // Keep copied artwork attached to its copied skeleton.
      kf.objs.splice(i + 1, 0, c); newSel.push({ lid: l.id, id: c.id });
    }
  }
  separateSmartCopies(copies);
  for(const c of copies.values())for(const b of c.nodePins||[])if(copies.has(b.to))b.to=copies.get(b.to).id;
  for(const c of copies.values())if(c.sbind&&copies.has(c.sbind.to))c.sbind.to=copies.get(c.sbind.to).id;
  for(const c of copies.values())if(c.skin&&copies.has(c.skin.to))c.skin.to=copies.get(c.skin.to).id;
  S.sel = newSel; commit();
}
function deleteSel() {
  if (!S.sel.length) return;
  pushUndo();
  const removed=new Set(selEval().filter(s=>s.o.skel).map(s=>s.id));
  for(const l of layers()) {
    const attached=C.evalLayerObjs(l,S.frame).filter(o=>removed.has(o.sbind?.to)||removed.has(o.skin?.to)||o.nodePins?.some(b=>removed.has(b.to)));
    if(!attached.length)continue;
    const key=C.ensureEditable(l,S.frame);
    for(const pose of attached){const o=key.objs.find(o=>o.id===pose.id);if(o){if(o.nodePins){o.contours=clone(pose.contours);retainNodePins(o,b=>!removed.has(b.to));}o.t={...pose.t};if(o.skin)skeletonSoftDetachObject(o,pose);delete o.sbind;}}
  }
  for (const { kf, ids } of editableSel()) kf.objs = kf.objs.filter((o) => !ids.includes(o.id));
  S.sel = []; S.nodeSel = null; commit();
}
/* Portable object clipboard: selected poses plus their symbol/media closure. */
let objectTransfer=null;
const clipboardDocs=new WeakMap();
function clipboardDocumentId(){
  if(S.projects)return S.projects.active;
  if(!clipboardDocs.has(S.doc))clipboardDocs.set(S.doc,uid());
  return clipboardDocs.get(S.doc);
}
function walkTransfer(value,fn){
  if(!value||typeof value!=='object')return;
  fn(value);
  for(const child of Object.values(value))if(child&&typeof child==='object')walkTransfer(child,fn);
}
function makeObjectTransfer(objects){
  const bundle={format:'oskyn-objects',version:1,source:clipboardDocumentId(),space:clipboardSpace,objects:clone(objects),lib:Object.create(null),images:Object.create(null),sounds:Object.create(null)};
  const visit=value=>walkTransfer(value,o=>{
    if(o.kind==='clip'&&typeof o.sym==='string'&&!Object.hasOwn(bundle.lib,o.sym)&&Object.hasOwn(S.doc.lib,o.sym)){
      const def=clone(S.doc.lib[o.sym]);bundle.lib[o.sym]=def;visit(def);
    }
    if(o.kind==='image'&&typeof o.img==='string'&&Object.hasOwn(S.doc.images,o.img))bundle.images[o.img]=clone(S.doc.images[o.img]);
    if(o.sound?.name&&Object.hasOwn(S.doc.sounds,o.sound.name))bundle.sounds[o.sound.name]=clone(S.doc.sounds[o.sound.name]);
  });
  visit(bundle.objects);
  const ids=new Set();walkTransfer(bundle.objects,o=>{if(o.id)ids.add(o.id);});
  // An unselected rig stays behind; its selected follower keeps the visible pose.
  walkTransfer(bundle.objects,o=>{if(Array.isArray(o.nodePins))retainNodePins(o,b=>ids.has(b.to));if(o.sbind&&!ids.has(o.sbind.to))delete o.sbind;if(o.bind&&!ids.has(o.bind.to))delete o.bind;});
  return bundle;
}
function parseObjectTransfer(text){
  if(!text||text[0]!=='{')return null;
  try{
    const b=JSON.parse(text);
    if(b.format!=='oskyn-objects'||b.version!==1||!Array.isArray(b.objects)||!b.objects.length||!b.lib||typeof b.lib!=='object'||Array.isArray(b.lib))return null;
    if(!b.objects.every(o=>o&&typeof o.kind==='string'&&o.t&&Number.isFinite(o.t.x)&&Number.isFinite(o.t.y)))return null;
    if(!Object.values(b.lib).every(d=>d&&Array.isArray(d.layers)))return null;
    b.images=b.images&&typeof b.images==='object'&&!Array.isArray(b.images)?b.images:{};
    b.sounds=b.sounds&&typeof b.sounds==='object'&&!Array.isArray(b.sounds)?b.sounds:{};
    return b;
  }catch(_){return null;}
}
function freshTransferIds(value){
  const ids=new Map();walkTransfer(value,o=>{if(typeof o.id==='string'&&!ids.has(o.id))ids.set(o.id,uid());});
  const refs=new Set(['id','parent','to','joint','bone','ref','layer']);
  walkTransfer(value,o=>{
    for(const [key,v] of Object.entries(o)){
      if(refs.has(key)&&typeof v==='string'&&ids.has(v))o[key]=ids.get(v);
      else if(['order','ids','bones'].includes(key)&&Array.isArray(v))o[key]=v.map(x=>typeof x==='string'&&ids.has(x)?ids.get(x):x);
      else if(key==='deltas'&&v&&typeof v==='object'&&!Array.isArray(v))o[key]=Object.fromEntries(Object.entries(v).map(([id,x])=>[ids.get(id)||id,x]));
    }
  });
  return ids;
}
function transferUniqueName(name,dict){
  const base=String(name||'Copy');let n=base,i=2;
  while(Object.hasOwn(dict,n)||['__proto__','constructor','prototype'].includes(n))n=base+' '+i++;
  return n;
}
function prepareObjectImport(bundle){
  const b=clone(bundle),names={lib:new Map(),images:new Map(),sounds:new Map()};
  for(const kind of ['lib','images','sounds']){
    const occupied={...S.doc[kind]};
    for(const [name,record] of Object.entries(b[kind])){
      // Media is immutable: identical records can be shared; symbols get independent definitions.
      const same=kind!=='lib'&&Object.hasOwn(occupied,name)&&JSON.stringify(occupied[name])===JSON.stringify(record);
      const dest=same?name:transferUniqueName(name,occupied);names[kind].set(name,dest);occupied[dest]=record;
    }
  }
  walkTransfer([b.objects,b.lib],o=>{
    if(o.kind==='clip'&&names.lib.has(o.sym))o.sym=names.lib.get(o.sym);
    if(o.kind==='image'&&names.images.has(o.img))o.img=names.images.get(o.img);
    if(o.sound&&names.sounds.has(o.sound.name))o.sound.name=names.sounds.get(o.sound.name);
  });
  freshTransferIds([b.objects,b.lib]);
  return {bundle:b,names};
}
function pastePortableObjects(bundle,inPlace){
  const l=curLayer();if(!l||l.locked||!l.visible){toast('Pick an unlocked, visible layer to paste into.');return;}
  const destination=inPlace?frameSpaceMatrix():null;
  if(inPlace&&(!Array.isArray(bundle.space)||bundle.space.length!==6||!bundle.space.every(Number.isFinite)||!destination)){protest('Paste in Place: open a unique symbol instance to preserve the scene position.');return;}
  const prepared=prepareObjectImport(bundle),b=prepared.bundle;
  pushUndo();
  for(const kind of ['lib','images','sounds'])for(const [name,record] of Object.entries(b[kind])){
    const dest=prepared.names[kind].get(name);S.doc[kind][dest]=record;
  }
  C.setLib(S.doc.lib);C.setImages(S.doc.images);persistImages();persistSounds();
  const key=C.ensureEditable(l,S.frame),placement=inPlace?mmul(minv(destination),bundle.space):null;
  for(const o of b.objects){if(placement)C.setObjMatrix(o,mmul(placement,matOf(o.t)));key.objs.push(o);}
  S.sel=b.objects.map(o=>({lid:l.id,id:o.id}));S.nodeSel=null;
  commit();refreshAll();renderLibrary(true);C.preloadImages().then(()=>invalidate()).catch(()=>{});
  toast('Pasted '+b.objects.length+' object'+(b.objects.length===1?'':'s'));
}

let clipboardSpace = null;
function copySel() {
  clipboardSpace=frameSpaceMatrix();pasteN=0;
  const selection=selEval(),rigs=new Set(selection.filter(s=>s.o.skel).map(s=>s.id));
  const objects=selection.map(({o})=>{
    if(o.skin && rigs.has(o.skin.to))return clone({...o,contours:o.skin.base});
    const posed=clone(C.softView(o));
    delete posed.skin;
    return posed;
  });
  // Internal Paste in Place must use the same detached poses as Ctrl+V.
  if(objects.length)objectTransfer=makeObjectTransfer(objects);
  S.clipboard=objects.length?clone(objectTransfer.objects):[];
  if(objects.length)toast('Copied '+objects.length+(objects.length>1?' objects':' object'));
}
let pasteN = 0;
function pasteClip(inPlace = false) {
  if(objectTransfer&&objectTransfer.source!==clipboardDocumentId()){pastePortableObjects(objectTransfer,inPlace);return;}
  if (!S.clipboard.length) return;
  if(pasteWouldCreateSymbolCycle({startObjs:S.clipboard})){protest('Paste blocked: a symbol cannot contain itself.');return;}
  const l = curLayer();
  if (!l || l.locked || !l.visible) { toast('Pick an unlocked, visible layer to paste into.'); return; }
  const destination = inPlace ? frameSpaceMatrix() : null;
  if(inPlace && (!clipboardSpace || !destination)){protest('Paste in Place: open a unique symbol instance to preserve the scene position.');return;}
  const placement = inPlace ? mmul(minv(destination),clipboardSpace) : null;
  pushUndo();
  const kf = C.ensureEditable(l, S.frame);
  if(!inPlace)pasteN++;
  const sel = [];
  const copies=new Map();
  for (const o of S.clipboard) { const c = clone(o); c.id = uid(); if(inPlace)C.setObjMatrix(c,mmul(placement,matOf(c.t)));else {c.t.x += 10 * pasteN; c.t.y += 10 * pasteN;} copies.set(o.id,c);kf.objs.push(c); sel.push({ lid: l.id, id: c.id }); }
  preparePasteCopies(copies,placement);
  S.sel = sel; commit();
}
function preparePasteCopies(copies,placement){
  separateSmartCopies(copies);
  for(const c of copies.values())if(c.nodePins){
    retainNodePins(c,b=>copies.get(b.to)?.skel);
    for(const b of c.nodePins||[]){
      b.to=copies.get(b.to).id;
      if(placement){
        const {dx,dy}=b;
        b.dx=placement[0]*dx+placement[2]*dy;
        b.dy=placement[1]*dx+placement[3]*dy;
      }
    }
  }
  // Only copied controllers can own the new artwork.
  for(const c of copies.values()){
    if(c.sbind){
      const rig=copies.get(c.sbind.to);
      if(rig?.skel)c.sbind=C.skeletonOffsets(c,rig,c.sbind.joint);
      else delete c.sbind;
    }
    if(c.bind){
      const rig=copies.get(c.bind.to);
      if(rig?.rig)c.bind.to=rig.id;
      else delete c.bind;
    }
    if(c.skin){
      const rig=copies.get(c.skin.to);
      if(rig?.skel){
        c.skin.to=rig.id;
        c.skin.object=mmul(placement||[1,0,0,1,10*pasteN,10*pasteN],c.skin.object);
      }else delete c.skin;
    }
  }
}
function nudgePivot(dx,dy){
  if(REC.armed||!['select','node'].includes(S.tool))return;
  const state=multiTransformState();
  if(state){MULTIX.pivot=[state.pivot[0]+dx,state.pivot[1]+dy];invalidate();return;}
  const one=singleSel();
  if(!one||getLayer(one.lid).locked||one.o.skel||one.o.mirror)return;
  pushUndo();C.ensureEditable(getLayer(one.lid),S.frame);
  const o=findEditable(one.lid,one.id),m=matOf(o.t),[x,y]=mapply(m,...getPivot(o));
  o.pivot=mapply(minv(m),x+dx,y+dy);
  commit();
}
function rotateByKey(degrees){
  if(REC.armed){protest('Leave Record mode before rotating with arrow keys.');return;}
  if(S.tool==='select'){
    const state=multiTransformState();
    if(!state)return kroganSelectionTransform(degrees<0?'rotateL':'rotateR',Math.abs(degrees));
    const originals=state.selected.map(({lid,id,o})=>({lid,id,t:clone(o.t)}));
    for(const o of originals)o.plan=multiRotationPlan(o);
    pushUndo();
    for(const lid of new Set(originals.map(o=>o.lid)))C.ensureEditable(getLayer(lid),S.frame);
    const d={originals,pivot:state.pivot};
    applyMultiRotation(d,degrees);multiRotationChannels(d);commit();C.freeBind.clear();refreshAll();return;
  }
  if(S.tool!=='node')return;
  const one=singleSel();
  const refs=multiNodeActive()?multiNodeRefs():kNodeKeys().map(key=>({lid:one.lid,id:one.id,...kNodeFromKey(key)}));
  const targets=refs.filter(r=>{
    const o=findEval(r.lid,r.id);
    return o&&!o.skin&&!o.skel&&!o.rig&&!getLayer(r.lid).locked&&o.contours?.[r.ci]?.nodes[r.ni];
  });
  if(!targets.length)return;
  pushUndo();
  for(const lid of new Set(targets.map(r=>r.lid)))C.ensureEditable(getLayer(lid),S.frame);
  const angle=degrees*Math.PI/180,c=Math.cos(angle),s=Math.sin(angle),frames=new Map();
  for(const r of targets){
    const o=findEditable(r.lid,r.id);
    if(!frames.has(o)){
      const m=matOf(o.t);
      frames.set(o,{m,inv:minv(m),pivot:mapply(m,...getPivot(o))});
    }
    const {m,inv,pivot:[x,y]}=frames.get(o),n=o.contours[r.ci].nodes[r.ni];
    const rotate=(a,b)=>{
      const [u,v]=mapply(m,a,b);
      return mapply(inv,x+c*(u-x)-s*(v-y),y+s*(u-x)+c*(v-y));
    };
    const [nx,ny]=rotate(n.x,n.y);
    for(const side of ['i','o']){
      const [hx,hy]=rotate(n.x+(n[side+'x']||0),n.y+(n[side+'y']||0));
      n[side+'x']=hx-nx;n[side+'y']=hy-ny;
    }
    n.x=nx;n.y=ny;
  }
  for(const o of frames.keys()){C.constrainImageMask(o);shapeDetachChanged(o);}
  commit();
}
function nudgeSelectedNodes(dx,dy){
  const multi=multiNodeActive(),one=multi?null:singleSel();
  const keys=multi?[]:kNodeKeys();
  const ref=multi?multiNodeRefs()[0]:keys.length&&one?{lid:one.lid,id:one.id,...kNodeFromKey(keys[0])}:null;
  if(!ref)return false;
  const o=findEval(ref.lid,ref.id),n=o?.contours?.[ref.ci]?.nodes[ref.ni];
  if(!n||o.rig||o.skin||o.skel||getLayer(ref.lid)?.locked)return true;
  const [x,y]=mapply(matOf(o.t),n.x,n.y);
  const drag={type:'node',...ref,multiNode:multi,nudge:true,part:'anchor',groupKeys:keys,start:{x,y}};
  S.drag=drag;
  try{nodeDrag({x:x+dx,y:y+dy},{});}
  finally{S.drag=null;}
  if(drag.started)commit();
  return true;
}
function nudge(dx, dy) {
  if(S.tool==='node'&&nudgeSelectedNodes(dx,dy))return;
  if (!S.sel.length) return;
  beginEditOnce();
  const selected=editableSel().flatMap(({kf,ids})=>kf.objs.filter(o=>ids.includes(o.id)));
  for(const o of translationTargets(selected)){o.t.x+=dx;o.t.y+=dy;}
  commit();
}

/* Boolean topology uses polygons; its output is reconstructed from the original
   cubic segments. Sampling vertices never become editing nodes. */
function kroganBooleanSources(objects) {
  const sources=[], chords=[];
  let minx=Infinity,miny=Infinity,maxx=-Infinity,maxy=-Infinity;
  for(const o of objects) {
    const m=C.matOf(o.t);
    for(const contour of o.contours) if(contour.closed && contour.nodes.length>=2)
      for(let i=0;i<contour.nodes.length;i++) {
        const start=contour.nodes[i],end=contour.nodes[(i+1)%contour.nodes.length];
        const curve=C.KroganBezier.fromOnionskynNodes(start,end).map(p=>{const q=C.mapply(m,p.x,p.y);return {x:q[0],y:q[1]};});
        for(const p of curve){minx=Math.min(minx,p.x);miny=Math.min(miny,p.y);maxx=Math.max(maxx,p.x);maxy=Math.max(maxy,p.y);}
        sources.push({curve,object:o,contour,index:i});
      }
  }
  const diagonal=Math.hypot(maxx-minx,maxy-miny)||1;
  const tolerance=Math.max(diagonal*1e-5,Math.max(Math.abs(minx),Math.abs(miny),Math.abs(maxx),Math.abs(maxy))*1e-13,1e-9);
  const near=Math.max(tolerance*1e-3,diagonal*1e-10),cell=Math.max(diagonal/96,tolerance*8);
  const distance2=(p,a,b)=>{
    const dx=b.x-a.x,dy=b.y-a.y,d=dx*dx+dy*dy,t=d?Math.max(0,Math.min(1,((p.x-a.x)*dx+(p.y-a.y)*dy)/d)):0;
    return (p.x-a.x-t*dx)**2+(p.y-a.y-t*dy)**2;
  };
  const rings=new Map();
  function flatten(source,c,ta,tb,depth,out) {
    if(chords.length>100000)throw Error('Path is too complex for a curve-preserving operation.');
    if(depth>=20 || Math.max(distance2(c[1],c[0],c[3]),distance2(c[2],c[0],c[3]))<=tolerance*tolerance) {
      if(Math.hypot(c[3].x-c[0].x,c[3].y-c[0].y)>near) {
        chords.push({a:c[0],b:c[3],source,ta,tb,id:chords.length});out.push([c[0].x,c[0].y]);
      }
      return;
    }
    const halves=C.KroganBezier.split(c),mid=(ta+tb)/2;
    flatten(source,halves[0],ta,mid,depth+1,out);flatten(source,halves[1],mid,tb,depth+1,out);
  }
  for(const source of sources) {
    let ring=rings.get(source.contour);if(!ring){ring=[];rings.set(source.contour,ring);}
    flatten(source,source.curve,0,1,0,ring);
  }
  const buckets=new Map();
  const cellX=x=>Math.floor((x-minx)/cell),cellY=y=>Math.floor((y-miny)/cell);
  for(const edge of chords) {
    for(let x=cellX(Math.min(edge.a.x,edge.b.x)-near);x<=cellX(Math.max(edge.a.x,edge.b.x)+near);x++)
      for(let y=cellY(Math.min(edge.a.y,edge.b.y)-near);y<=cellY(Math.max(edge.a.y,edge.b.y)+near);y++) {
        const key=x+','+y;let list=buckets.get(key);if(!list){list=[];buckets.set(key,list);}list.push(edge);
      }
  }
  // polygon-clipping uses nonzero winding within a ring. Resolve a
  // self-crossing even-odd ring by XORing its triangle fan first.
  const crossing=new Set(),checked=new Set();
  const cross=(a,b,c)=>(b.x-a.x)*(c.y-a.y)-(b.y-a.y)*(c.x-a.x);
  for(const lists of buckets.values())for(let i=0;i<lists.length;i++)for(let j=i+1;j<lists.length;j++) {
    const a=lists[i],b=lists[j];
    if(a.source.contour!==b.source.contour || a.source.object.nz || crossing.has(a.source.contour))continue;
    const key=Math.min(a.id,b.id)+','+Math.max(a.id,b.id);if(checked.has(key))continue;checked.add(key);
    if(cross(a.a,a.b,b.a)*cross(a.a,a.b,b.b)<-(near**4) && cross(b.a,b.b,a.a)*cross(b.a,b.b,a.b)<-(near**4))crossing.add(a.source.contour);
  }
  const geometries=objects.map(o=>{
    if(o.nz || !o.contours.some(c=>crossing.has(c)))return eFillGeom(o,C.matOf(o.t),contour=>rings.get(contour)||[]);
    let parts=[];
    for(const contour of o.contours) {
      const ring=rings.get(contour);if(!ring||ring.length<3)continue;
      if(!crossing.has(contour)){parts.push([[ring]]);continue;}
      for(let i=1;i<ring.length-1;i++) {
        const a=ring[0],b=ring[i],c=ring[i+1];
        if(Math.abs((b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]))>near*near)parts.push([[[a,b,c]]]);
      }
    }
    while(parts.length>1){const next=[];for(let i=0;i<parts.length;i+=2)next.push(i+1<parts.length?polygonClipping.xor(parts[i],parts[i+1]):parts[i]);parts=next;}
    return parts[0]||[];
  });
  function match(a,b,preferred) {
    const p={x:(a[0]+b[0])/2,y:(a[1]+b[1])/2};
    const candidates=buckets.get(cellX(p.x)+','+cellY(p.y))||[];let best=null;
    for(const edge of candidates) {
      const dx=edge.b.x-edge.a.x,dy=edge.b.y-edge.a.y,den=dx*dx+dy*dy;
      const project=p=>((p[0]-edge.a.x)*dx+(p[1]-edge.a.y)*dy)/den;
      const u=project(a),v=project(b),slack=near/Math.sqrt(den);
      if(Math.min(u,v)<-slack||Math.max(u,v)>1+slack)continue;
      const error=Math.max(distance2({x:a[0],y:a[1]},edge.a,edge.b),distance2({x:b[0],y:b[1]},edge.a,edge.b));
      if(error>near*near*16)continue;
      if(!best || (edge.source===preferred && best.source!==preferred) || (edge.source===best.source && error<best.error)) {
        const param=t=>edge.ta+Math.max(0,Math.min(1,t))*(edge.tb-edge.ta);
        best={source:edge.source,t0:param(u),t1:param(v),error};
      }
    }
    return best;
  }
  const evaluate=(c,t)=>C.KroganBezier.evalC(c,t);
  const tangent=(c,t)=>{const u=1-t;return {x:3*(u*u*(c[1].x-c[0].x)+2*u*t*(c[2].x-c[1].x)+t*t*(c[3].x-c[2].x)),y:3*(u*u*(c[1].y-c[0].y)+2*u*t*(c[2].y-c[1].y)+t*t*(c[3].y-c[2].y))};};
  function refine(a,b) {
    const ca=a.source.curve,cb=b.source.curve;let t=a.t1,u=b.t0;
    for(let i=0;i<20;i++) {
      const p=evaluate(ca,t),q=evaluate(cb,u),dx=q.x-p.x,dy=q.y-p.y;
      if(Math.hypot(dx,dy)<near)break;
      const v=tangent(ca,t),w=tangent(cb,u),det=v.y*w.x-v.x*w.y;
      if(Math.abs(det)<diagonal*diagonal*1e-16)break;
      const dt=(-dx*w.y+dy*w.x)/det,du=(v.x*dy-v.y*dx)/det;
      t=Math.max(0,Math.min(1,t+dt));u=Math.max(0,Math.min(1,u+du));
    }
    const p=evaluate(ca,t),q=evaluate(cb,u);
    if(Math.hypot(p.x-q.x,p.y-q.y)>tolerance*3)throw Error('An ambiguous curve junction could not be reconstructed safely.');
    a.t1=t;b.t0=u;
  }
  function splitAt(c,t) {
    const mix=(a,b)=>({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t});
    const a=mix(c[0],c[1]),b=mix(c[1],c[2]),d=mix(c[2],c[3]),e=mix(a,b),f=mix(b,d),g=mix(e,f);
    return [[c[0],a,e,g],[g,f,d,c[3]]];
  }
  function portion(c,t0,t1) {
    const reverse=t0>t1,lo=Math.min(t0,t1),hi=Math.max(t0,t1);
    let part=hi<1?splitAt(c,hi)[0]:c.map(p=>({...p}));
    if(lo>0)part=splitAt(part,lo/hi)[1];
    return reverse?part.slice().reverse():part;
  }
  function reconstruct(ring,inv) {
    const pts=ring.slice(0,-1),edges=[];
    for(let i=0;i<pts.length;i++) {
      const a=pts[i],b=pts[(i+1)%pts.length];if(Math.hypot(a[0]-b[0],a[1]-b[1])<=near)continue;
      const preferred=edges.length?edges[edges.length-1].source:null;
      const edge=match(a,b,preferred);
      if(edge){edges.push(edge);continue;}
      // Clipping may coalesce several collinear source edges into one edge.
      // Restore their junctions before looking up the original cubic spans.
      const dx=b[0]-a[0],dy=b[1]-a[1],den=dx*dx+dy*dy,ts=[0,1];
      for(const chord of chords)for(const p of [chord.a,chord.b]) {
        const t=((p.x-a[0])*dx+(p.y-a[1])*dy)/den;
        if(t>1e-10&&t<1-1e-10&&Math.hypot(p.x-a[0]-t*dx,p.y-a[1]-t*dy)<=near*4)ts.push(t);
      }
      ts.sort((a,b)=>a-b);const unique=ts.filter((t,j)=>!j||t-ts[j-1]>1e-10);
      for(let j=1;j<unique.length;j++) {
        const p=[a[0]+dx*unique[j-1],a[1]+dy*unique[j-1]],q=[a[0]+dx*unique[j],a[1]+dy*unique[j]];
        const part=match(p,q,edges.length?edges[edges.length-1].source:null);
        if(!part)throw Error('Could not recover an original curve edge; inputs were left unchanged.');
        edges.push(part);
      }
    }
    if(!edges.length)return null;
    const same=(a,b)=>a.source===b.source && Math.abs(a.t1-b.t0)<1e-7 && (a.t1-a.t0)*(b.t1-b.t0)>0;
    let first=edges.findIndex((e,i)=>!same(edges[(i-1+edges.length)%edges.length],e));
    if(first<0)throw Error('A closed curve could not be reconstructed.');
    const runs=[];
    for(let j=0;j<edges.length;j++) {
      const edge=edges[(first+j)%edges.length],last=runs[runs.length-1];
      if(last && same(last,edge))last.t1=edge.t1;else runs.push({...edge});
    }
    for(let i=0;i<runs.length;i++)refine(runs[i],runs[(i+1)%runs.length]);
    const curves=runs.map(run=>portion(run.source.curve,run.t0,run.t1));
    const nodes=curves.map((curve,i)=>{
      const prev=curves[(i-1+curves.length)%curves.length];
      const p=C.mapply(inv,curve[0].x,curve[0].y),incoming=C.mapply(inv,prev[2].x,prev[2].y),outgoing=C.mapply(inv,curve[1].x,curve[1].y);
      const n=C.node(p[0],p[1]);n.ix=incoming[0]-n.x;n.iy=incoming[1]-n.y;n.ox=outgoing[0]-n.x;n.oy=outgoing[1]-n.y;
      const scale=Math.hypot(n.ix,n.iy)*Math.hypot(n.ox,n.oy);
      n.s=scale>1e-16 && (n.ix*n.ox+n.iy*n.oy)/scale < -0.99999;
      return n;
    });
    if(nodes.length<2)return null;
    return {closed:true,nodes};
  }
  return {geometries,reconstruct};
}

/* Curve-preserving Boolean operations. */
function differenceNodeLineage(source,result) {
  if(source.contours.length!==result.contours.length)return false;
  const closest=(a,b,n)=>{
    const distance=t=>{const p=C.bezPt(a,b,t);return (p[0]-n.x)**2+(p[1]-n.y)**2;};
    let t=0,cost=Infinity;for(let k=0;k<=32;k++){const d=distance(k/32);if(d<cost){cost=d;t=k/32;}}
    let lo=Math.max(0,t-1/32),hi=Math.min(1,t+1/32);
    for(let k=0;k<22;k++){const p=lo+(hi-lo)/3,q=hi-(hi-lo)/3;if(distance(p)<distance(q))hi=q;else lo=p;}
    t=(lo+hi)/2;return {t,cost:distance(t)};
  };
  const planned=[];
  for(let ci=0;ci<source.contours.length;ci++){
    const a=source.contours[ci],b=clone(result.contours[ci]);if(!a.closed||!b.closed)return false;
    const bounds=C.contoursBounds([a]),eps=Math.max(1e-7,Math.hypot(bounds.x1-bounds.x0,bounds.y1-bounds.y0)*1e-6),used=new Set();
    for(const n of b.nodes){const old=a.nodes.find(q=>!used.has(q.mid)&&Math.hypot(q.x-n.x,q.y-n.y)<eps);if(old){n.mid=old.mid;used.add(old.mid);if(old.birth)n.birth=clone(old.birth);}}
    if(used.size<2)return false;
    const area=c=>c.nodes.reduce((v,n,i)=>{const q=c.nodes[(i+1)%c.nodes.length];return v+n.x*q.y-q.x*n.y;},0),direction=area(a)*area(b)<0?-1:1;
    const groups=new Map();
    b.nodes.forEach((n,index)=>{if(n.mid)return;let edge=0,best={cost:Infinity};for(let i=0;i<a.nodes.length;i++){const q=closest(a.nodes[i],a.nodes[(i+1)%a.nodes.length],n);if(q.cost<best.cost){edge=i;best=q;}}n.mid=uid();n.birth=[a.nodes[edge].mid,a.nodes[(edge+1)%a.nodes.length].mid,clamp(best.t,.001,.999)];if(!groups.has(edge))groups.set(edge,[]);groups.get(edge).push({n,index});});
    const ordered=direction>0?b.nodes:b.nodes.slice().reverse(),count=a.nodes.length,mod=v=>(v%count+count)%count;
    for(let i=0;i<ordered.length;i++){
      const start=a.nodes.findIndex(q=>q.mid===ordered[i].mid);if(start<0)continue;
      const run=[];let step=1;
      while(step<ordered.length&&!used.has(ordered[(i+step)%ordered.length].mid)){run.push(ordered[(i+step)%ordered.length]);step++;}
      const end=a.nodes.findIndex(q=>q.mid===ordered[(i+step)%ordered.length].mid),span=mod(end-start);let last=0;
      run.forEach((n,j)=>{const left=a.nodes.findIndex(q=>q.mid===n.birth[0]);let t=mod(left+n.birth[2]-start);if(t>=span)t=span*(j+1)/(run.length+1);t=clamp(t,last+1e-5,span-(run.length-j)*1e-5);last=t;const position=mod(start+t),edge=Math.floor(position);n.birth=[a.nodes[edge].mid,a.nodes[(edge+1)%count].mid,clamp(position-edge,1e-6,1-1e-6)];});
    }
    groups.clear();b.nodes.forEach((n,index)=>{if(used.has(n.mid))return;const edge=n.birth[0];if(!groups.has(edge))groups.set(edge,[]);groups.get(edge).push({n,index});});
    for(const group of groups.values()){
      group.sort((x,y)=>Math.abs(x.n.birth[2]-y.n.birth[2])<1e-5?direction*(x.index-y.index):x.n.birth[2]-y.n.birth[2]);
      let last=0;group.forEach(({n},i)=>{n.birth[2]=clamp(n.birth[2],last+1e-6,1-(group.length-i)*1e-6);last=n.birth[2];});
    }
    b.gone=clone(a.gone||[]);
    for(const n of a.nodes)if(!used.has(n.mid)){
      let edge=0,best={cost:Infinity};for(let i=0;i<b.nodes.length;i++){const q=closest(b.nodes[i],b.nodes[(i+1)%b.nodes.length],n);if(q.cost<best.cost){edge=i;best=q;}}
      const origin=q=>{const old=a.nodes.findIndex(p=>p.mid===q.mid);if(old>=0)return old;const left=a.nodes.findIndex(p=>p.mid===q.birth?.[0]);return left<0?null:left+q.birth[2];};
      const target=a.nodes.indexOf(n),count=a.nodes.length,mod=v=>(v%count+count)%count;
      for(let i=0;i<b.nodes.length;i++){const u=origin(b.nodes[i]),v=origin(b.nodes[(i+1)%b.nodes.length]);if(u==null||v==null)continue;const span=mod(direction*(v-u)),offset=mod(direction*(target-u));if(offset>1e-8&&offset<span-1e-8){edge=i;best=closest(b.nodes[i],b.nodes[(i+1)%b.nodes.length],n);break;}}
      b.gone=b.gone.filter(q=>q.mid!==n.mid);b.gone.push({mid:n.mid,birth:[b.nodes[edge].mid,b.nodes[(edge+1)%b.nodes.length].mid,clamp(best.t,.001,.999)]});
    }
    planned.push(b);
  }
  // Use identity mapping only when both ends can actually be reconciled.
  const probe=C.morphContours(source.contours,planned,.5);
  const wanted=new Set([...source.contours.flatMap(c=>c.nodes.map(n=>n.mid)),...planned.flatMap(c=>c.nodes.map(n=>n.mid))]);
  if(!probe||[...wanted].some(id=>!probe.some(c=>c.nodes.some(n=>n.mid===id))))return false;
  result.contours=planned;return true;
}
let bitmapPathBusy=false;
async function bitmapPathBoolean(op,chosen) {
  if(bitmapPathBusy)return;
  if(!['difference','division','intersection','intersection-bottom'].includes(op)){toast('Union is for vector paths. Use Difference, Division or Intersection to cut a bitmap.');return;}
  if(chosen.length!==2||chosen[0].lid!==chosen[1].lid){toast('Select one bitmap and one cutter on the same layer.');return;}
  const layer=getLayer(chosen[0].lid);
  if(!layer||layer.locked||layer.visible===false){toast('Unlock and show the selected layer first.');return;}
  const ids=new Set(chosen.map(s=>s.id)),evaluated=C.evalLayerObjs(layer,S.frame).filter(o=>ids.has(o.id)),[bottom,top]=evaluated;
  if(evaluated.length!==2||bottom.kind!=='image'||top.kind!=='path'||top.skel){toast('Place the Pen path or filled cutter above the bitmap, then select both.');return;}
  const filled=top.fill!=null||top.contours.some(c=>c.closed),stroked=!!top.stroke&&top.sw>0,knife=!filled;
  if(knife&&op!=='division'){toast('Use Division for an open knife line. Close the contour for Difference or Intersection.');return;}
  if(!filled&&!stroked){toast('The cutter needs a fill or a visible stroke.');return;}
  const record=S.doc.images?.[bottom.img];if(!record?.b64){toast('The bitmap image data is missing.');return;}
  const matrix=matOf(bottom.t),det=matrix[0]*matrix[3]-matrix[1]*matrix[2];
  if(Math.abs(det)<1e-12||!(bottom.w>0&&bottom.h>0)){toast('The bitmap has no editable size.');return;}
  const doc=S.doc,frame=S.frame,selectionKey=JSON.stringify(S.sel),editKey=JSON.stringify(S.edit.map(e=>e.sym)),signature=JSON.stringify(evaluated);
  bitmapPathBusy=true;
  try{
    const image=await new Promise((resolve,reject)=>{const img=new Image();img.onload=()=>resolve(img);img.onerror=()=>reject(Error('Could not read the bitmap.'));img.src='data:'+record.mime+';base64,'+record.b64;});
    if(S.doc!==doc||S.frame!==frame||getLayer(layer.id)!==layer||JSON.stringify(S.sel)!==selectionKey||JSON.stringify(S.edit.map(e=>e.sym))!==editKey||JSON.stringify(C.evalLayerObjs(layer,frame).filter(o=>ids.has(o.id)))!==signature)return;
    const w=image.naturalWidth,h=image.naturalHeight;
    if(w>16384||h>16384||w*h>24000000)throw Error('Bitmap is too large to cut at full resolution.');
    const original=document.createElement('canvas');original.width=w;original.height=h;const ctx=original.getContext('2d',{willReadFrequently:true});
    if(bottom.contours){ctx.save();ctx.scale(w/bottom.w,h/bottom.h);const crop=new Path2D();C.tracePath(crop,C.imageMaskContours(bottom));ctx.clip(crop,'evenodd');ctx.drawImage(image,0,0,bottom.w,bottom.h);ctx.restore();}else ctx.drawImage(image,0,0);
    const pixels=ctx.getImageData(0,0,w,h).data;
    const mask=document.createElement('canvas');mask.width=w;mask.height=h;const mc=mask.getContext('2d',{willReadFrequently:true});
    const base=mmul([w/bottom.w,0,0,h/bottom.h,0,0],minv(matrix)),shape=new Path2D();C.tracePath(shape,top.contours);
    mc.fillStyle=mc.strokeStyle='#ffffff';
    if(filled){const m=mmul(base,matOf(top.t));mc.setTransform(...m);mc.fill(shape,top.nz?'nonzero':'evenodd');}
    else{
      const world=new Path2D();world.addPath(shape,new DOMMatrix(matOf(top.t)));const pixelPath=new Path2D();pixelPath.addPath(world,new DOMMatrix(base));mc.setTransform(1,0,0,1,0,0);mc.lineWidth=1;mc.lineCap='round';mc.lineJoin='round';
      mc.stroke(pixelPath);
    }
    const coverage=mc.getImageData(0,0,w,h).data,division=op==='division',keepBottom=op==='intersection-bottom';
    // Division assigns each source pixel to exactly one piece: no lost pixels,
    // duplicated antialiased edges or dark seams when the two pieces rejoin.
    const alpha=(i,inside)=>{const a=pixels[i+3],m=division?(coverage[i+3]>=128?255:0):coverage[i+3];return Math.round(a*(inside?m:255-m)/255);};
    let overlap=false;for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]&&(division?coverage[i+3]>=128:coverage[i+3]>0)){overlap=true;break;}
    if(!overlap){toast('The cutter does not overlap visible bitmap pixels. Nothing changed.');return;}
    let regions=division?[false,true]:[op!=='difference'],labels=null;
    if(knife){
      const count=w*h,queue=new Int32Array(count);labels=new Int32Array(count);
      for(let i=0;i<count;i++)labels[i]=pixels[i*4+3]?(coverage[i*4+3]?-2:0):-1;
      let groups=0;
      for(let start=0;start<count;start++)if(labels[start]===0){
        if(++groups>128)throw Error('The knife creates too many separate pieces.');
        let head=0,tail=0;queue[tail++]=start;labels[start]=groups;
        const visit=j=>{if(labels[j]===0){labels[j]=groups;queue[tail++]=j;}};while(head<tail){const i=queue[head++],x=i%w;if(x)visit(i-1);if(x+1<w)visit(i+1);if(i>=w)visit(i-w);if(i+w<count)visit(i+w);}
      }
      if(groups<2){toast('The knife must cross the visible bitmap from edge to edge. Nothing changed.');return;}
      // Restore every pixel on the temporary barrier to one neighbouring piece.
      let head=0,tail=0;for(let i=0;i<count;i++)if(labels[i]>0)queue[tail++]=i;
      const spread=(j,group)=>{if(labels[j]===-2){labels[j]=group;queue[tail++]=j;}};while(head<tail){const i=queue[head++],x=i%w;if(x)spread(i-1,labels[i]);if(x+1<w)spread(i+1,labels[i]);if(i>=w)spread(i-w,labels[i]);if(i+w<count)spread(i+w,labels[i]);}
      for(let i=0;i<count;i++)if(labels[i]===-2)labels[i]=1;
      regions=Array.from({length:groups},(_,i)=>i+1);
    }
    const pieceAlpha=(i,region)=>labels?(labels[i/4]===region?pixels[i+3]:0):alpha(i,region),prepared=[];
    for(const inside of regions){
      let x0=w,y0=h,x1=-1,y1=-1;
      for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(pieceAlpha((y*w+x)*4,inside)){x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);}
      if(x1<x0)continue;
      const canvas=document.createElement('canvas');canvas.width=x1-x0+1;canvas.height=y1-y0+1;const out=canvas.getContext('2d'),data=out.createImageData(canvas.width,canvas.height);
      for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){const i=((y+y0)*w+x+x0)*4,j=(y*canvas.width+x)*4;data.data[j]=pixels[i];data.data[j+1]=pixels[i+1];data.data[j+2]=pixels[i+2];data.data[j+3]=pieceAlpha(i,inside);}
      out.putImageData(data,0,0);prepared.push({x:x0,y:y0,w:canvas.width,h:canvas.height,b64:canvas.toDataURL('image/png').split(',')[1]});
    }
    if(!prepared.length&&op!=='difference'){toast('The cut result is empty. Nothing changed.');return;}
    pushUndo();const key=C.ensureEditable(layer,frame),index=key.objs.findIndex(o=>o.id===bottom.id),images=doc.images||(doc.images={}),outputs=[],batch=division&&prepared.length>1?uid():null;
    for(const part of prepared){
      let number=1;while(images['Cut '+number+'.png'])number++;const name='Cut '+number+'.png';
      images[name]={name,mime:'image/png',b64:part.b64,w:part.w,h:part.h,size:Math.ceil(part.b64.length*3/4)};
      const o=clone(bottom),dx=part.x*bottom.w/w,dy=part.y*bottom.h/h,p=mapply(matrix,dx,dy);
      o.id=!keepBottom&&!outputs.length?bottom.id:uid();o.img=name;o.w=part.w*bottom.w/w;o.h=part.h*bottom.h/h;o.t={...bottom.t,x:p[0],y:p[1]};
      delete o.rasterJoin;delete o.contours;
      if(batch)o.rasterJoin={batch,part:outputs.length,count:prepared.length,width:w,height:h,logicalW:bottom.w,logicalH:bottom.h,x:part.x,y:part.y,w:part.w,h:part.h,...(bottom.rasterJoin?{parent:clone(bottom.rasterJoin)}:{})};
      if(o.pivot)o.pivot=[o.pivot[0]-dx,o.pivot[1]-dy];
      if(o.sbind){const rig=skeletonList().find(r=>r.id===o.sbind.to)?.o;if(rig)o.sbind=C.skeletonOffsets(o,rig,o.sbind.joint);else delete o.sbind;}
      outputs.push(o);
    }
    key.objs=key.objs.filter(o=>o.id!==top.id&&(keepBottom||o.id!==bottom.id));const insertAt=keepBottom?key.objs.findIndex(o=>o.id===bottom.id)+1:Math.min(index,key.objs.length);key.objs.splice(insertAt,0,...outputs);
    S.sel=outputs.map(o=>({lid:layer.id,id:o.id}));S.nodeSel=null;S.kNodeSelection=[];
    C.setImages(images);persistImages();await C.preloadImages();commit();refreshAll();renderLibrary(true);
    toast('Bitmap '+op+': '+outputs.length+' piece(s). Undo restores both inputs.');
  }catch(error){toast('Bitmap cut failed: '+(error.message||error));}
  finally{bitmapPathBusy=false;}
}
function kroganPathBoolean(op) {
  if(selEval().some(s=>s.o.skin)){toast('Detach the soft body before path operations.');return;}
  if(selEval().some(s=>s.o.kind==='image')){bitmapPathBoolean(op,selEval());return;}
  if(selEval().some(s=>s.o.skel)){toast('Skeletons are control guides. Select artwork for path operations.');return;}
  const chosen = selEval();
  if (chosen.length !== 2 || chosen.some(s => s.o.kind !== 'path' || !s.o.contours.some(c => c.closed && c.nodes.length >= 2))) {
    toast('Path: select exactly two closed, filled path shapes.'); return;
  }
  if (chosen[0].lid !== chosen[1].lid) {
    toast('Path: for now, put both shapes on the same layer.'); return;
  }
  const layer = getLayer(chosen[0].lid);
  if (!layer || layer.locked || !layer.visible) { toast('Path: unlock and show the layer.'); return; }
  const current = C.kfFor(layer, S.frame);
  if (!current || !chosen.every(s => current.objs.some(o => o.id === s.id))) {
    toast('Path: select shapes on an editable keyframe.'); return;
  }
  const selectedIds = new Set(chosen.map(s => s.id));
  const originals = current.objs.filter(o => selectedIds.has(o.id));
  const bottom = originals[0], top = originals[1];
  if (!bottom || !top || bottom.fill == null || top.fill == null) {
    toast('Path: both shapes must have a fill.'); return;
  }
  if (typeof polygonClipping === 'undefined' || typeof eFillGeom !== 'function') {
    toast('Path: polygon clipping library not loaded.'); return;
  }
  try {
    const inv = C.minv(C.matOf(bottom.t));
    function buildPieces(curves) {
      const [a,b] = curves ? curves.geometries : [
        eFillGeom(bottom,C.matOf(bottom.t)),
        eFillGeom(top,C.matOf(top.t))
      ];
      if (!a || !b) throw new Error('Shapes need closed filled contours.');
      const results = op === 'division'
        ? [polygonClipping.difference(a,b), polygonClipping.intersection(a,b)]
        : [(op === 'intersection' || op === 'intersection-bottom') ? polygonClipping.intersection(a,b)
          : op === 'union' ? polygonClipping.union(a,b) : polygonClipping.difference(a,b)];
      const pieces = [];
      for (const result of results) {
        if (!result) continue;
        for (const poly of result) {
          const contours = [];
          for (const ring of poly) {
            if (curves) {
              const contour = curves.reconstruct(ring,inv);
              if (contour) contours.push(contour);
            } else {
              const points = ring.slice(0,-1);
              if (points.length < 3) continue;
              contours.push({closed:true,nodes:points.map(p => {
                const xy = C.mapply(inv,p[0],p[1]);
                return C.node(xy[0],xy[1]);
              })});
            }
          }
          if (contours.length) pieces.push(contours);
        }
      }
      return pieces;
    }
    let pieces, usedFallback = false;
    try {
      pieces = buildPieces(kroganBooleanSources([bottom,top]));
    } catch (curveError) {
      // Retry the original, coarser polygon operation before changing the document.
      // Discard the entire partial reconstruction so curves and polygons never mix.
      console.warn('Curve preservation unavailable; using polygon fallback:',curveError);
      pieces = buildPieces(null);
      usedFallback = true;
    }
    if (!pieces.length) { toast('Path: result is empty; nothing changed.'); return; }
    pushUndo();
    if(op==='difference'&&pieces.length===1)seedMorphNodes(layer,bottom.id);
    const editable = C.ensureEditable(layer,S.frame);
    const index = editable.objs.findIndex(o => o.id === bottom.id);
    if (index < 0) { toast('Path: editable object missing.'); return; }
    const isIntersection = op === 'intersection' || op === 'intersection-bottom';
    const keepBottom = op === 'intersection-bottom';
    const output = pieces.map((contours,i) => {
      // Intersection inherits the TOP object's appearance, but retains the
      // BOTTOM object's transform because polygon coordinates are bottom-local.
      const obj = clone(bottom);
      obj.id = uid();
      obj.contours = contours;
      // Difference cuts the geometry while retaining an intact ellipse's
      // alignment frame. Stamp the new geometry so later node edits release it.
      const frame=bottom.arc||bottom.ellipseFrame;
      const keepFrame=op==='difference'&&frame&&Number.isFinite(frame.rx)&&Number.isFinite(frame.ry)&&frame.rx>0&&frame.ry>0&&(bottom.arc||frame.path===JSON.stringify(bottom.contours));
      delete obj.star;
      delete obj.arc; // Boolean output is an ordinary path, not an editable ellipse.
      delete obj.ellipseFrame;
      if(keepFrame)obj.ellipseFrame={rx:frame.rx,ry:frame.ry,path:JSON.stringify(contours)};
      obj.nz = true; // Preserve outer/inner winding and holes.
      if (isIntersection) {
        obj.fill = clone(top.fill);
        obj.stroke = clone(top.stroke);
        obj.sw = top.sw;
        obj.op = top.op;
      }
      return obj;
    });
    if(op==='difference'&&output.length===1){
      const source=editable.objs.find(o=>o.id===bottom.id);
      if(source&&differenceNodeLineage(source,output[0])){output[0].id=bottom.id;if(output[0].ellipseFrame)output[0].ellipseFrame.path=JSON.stringify(output[0].contours);}
    }
    // Optional mode keeps the complete original bottom object underneath.
    // Both inputs are removed in normal mode; only the top is removed when
    // keeping the bottom. Insert outputs immediately above the bottom object.
    editable.objs = editable.objs.filter(o => o.id !== top.id && (keepBottom || o.id !== bottom.id));
    const insertAt = keepBottom
      ? editable.objs.findIndex(o => o.id === bottom.id) + 1
      : Math.min(index,editable.objs.length);
    editable.objs.splice(insertAt,0,...output);
    S.sel = output.map(o => ({lid:layer.id,id:o.id}));
    S.nodeSel=null; S.kNodeSelection=[];
    commit();
    toast('KROGAN '+op+': '+output.length+' piece(s). '+(usedFallback ? 'Complex shape: polygon fallback used. Simplify can reduce nodes.' : 'Original curves preserved.'));
  } catch (err) {
    console.error('KROGAN path boolean:',err);
    toast('Path operation failed: '+(err && err.message ? err.message : 'unknown error'));
  }
}


/* KROGAN: reduce polygon-clipping nodes while reconstructing Bézier handles. */
function simplifyShapeTweenConflict(chosen){
  for(const s of chosen){
    const l=getLayer(s.lid),i=C.kfIndexAt(l,S.frame),key=l.kfs[i],prev=l.kfs[i-1],next=l.kfs[i+1];
    if(!key)continue;
    if(key.tween==='shape'&&next&&[...C.tweenPairs(key,next).keys()].some(o=>o.id===s.id))return true;
    if(prev?.tween==='shape'&&[...C.tweenPairs(prev,key).values()].some(o=>o.id===s.id))return true;
  }
  return false;
}
function kroganPathSimplify() {
  if(selEval().some(s=>s.o.skin)){protest('Detach the soft body before simplifying its contour.');return;}
  if(selEval().some(s=>s.o.skel)){protest('Skeletons are control guides. Select artwork to simplify.');return;}
  const chosen=selEval().filter(s=>s.o.kind==='path'&&!s.o.deformFrame&&getLayer(s.lid)?.visible&&!getLayer(s.lid)?.locked);
  if(!chosen.length){protest('Simplify: select an unlocked path first.');return;}
  // Changing one endpoint's topology can trigger expensive correspondence work
  // and destroy the intended animation. Refuse before history/keyframe edits.
  if(simplifyShapeTweenConflict(chosen)){protest('Simplify: this path belongs to a Shape Tween. Simplify before creating the tween, or remove its incoming/outgoing Shape Tween first. Nothing changed.');return;}
  const changes=[];let total=0;
  for(const s of chosen){
    const contours=s.o.contours.map(c=>C.kroganSimplifyContour(c));
    const count=contours.reduce((sum,r)=>sum+r.removed,0);
    if(count){changes.push({lid:s.lid,id:s.id,contours:contours.map(r=>r.contour)});total+=count;}
  }
  if(!total){protest('Simplify: no removable nodes.');return;}
  pushUndo();
  for(const {lid,id,contours} of changes){const key=C.ensureEditable(getLayer(lid),S.frame),o=key.objs.find(o=>o.id===id);if(o){o.contours=contours;delete o.star;}}
  S.nodeSel=null;S.kNodeSelection=[];commit();
  toast('KROGAN Simplify: removed '+total+' nodes. Ctrl+Z to undo.');
}

/* ---------- menus & modal ---------- */
let menuEl = null, menuAnchor = null;
function closeMenu() { if (menuEl) menuEl.remove(); menuEl = null; if (menuAnchor) menuAnchor.setAttribute('aria-expanded', 'false'); menuAnchor = null; }
function showMenu(anchor, items, pos) {
  closeMenu();
  const m = document.createElement('div');
  m.className = 'menu-pop'; m.setAttribute('role', 'menu');
  for (const it of items) {
    if (it === '-') { m.appendChild(document.createElement('hr')); continue; }
    const b = document.createElement('button');
    b.setAttribute('role', 'menuitem');
    b.innerHTML = '<span></span>' + (it.kbd ? '<kbd></kbd>' : '');
    b.firstChild.textContent = it.label;
    if (it.kbd) b.lastChild.textContent = it.kbd;
    b.disabled = !!it.disabled;
    b.addEventListener('click', () => { if (!it.keepOpen) closeMenu(); it.fn(); });
    m.appendChild(b);
  }
  if(anchor?.id==='zVal'){m.style.maxHeight='calc(100vh - 60px)';m.style.overflowY='auto';}
  document.body.appendChild(m);
  const r = anchor ? anchor.getBoundingClientRect() : null;
  let x = pos ? pos.x : r.left, y = pos ? pos.y : r.bottom + 4;
  const mr = m.getBoundingClientRect();
  x = Math.min(x, window.innerWidth - mr.width - 8); y = Math.min(y, window.innerHeight - mr.height - 8);
  m.style.left = Math.max(8, x) + 'px'; m.style.top = Math.max(8, y) + 'px';
  menuEl = m; menuAnchor = anchor;
  if (anchor) anchor.setAttribute('aria-expanded', 'true');
}
window.addEventListener('pointerdown', (e) => { if (menuEl && !menuEl.contains(e.target) && e.target !== menuAnchor) closeMenu(); }, true);
const modalBg = $('#modalBg');
let modalCancel = null;
function openModal(title, html, buttons) {
  closeMenu();
  $('#mTitle').textContent = title;
  $('#mBody').innerHTML = html;
  const f = $('#mFoot'); f.textContent = '';
  for (const b of buttons || [{ label: 'Close' }]) {
    const el = document.createElement('button');
    el.className = 'btn' + (b.primary ? ' primary' : ''); el.textContent = b.label;
    el.addEventListener('click', () => { if (b.fn) b.fn(); if (!b.keep) closeModal(); });
    f.appendChild(el);
  }
  modalBg.classList.add('on');
  const first = f.querySelector('.primary') || f.querySelector('button');
  if (first) first.focus();
  return $('#mBody');
}
function closeModal() { modalBg.classList.remove('on'); $('#modal').classList.remove('wide'); if (modalCancel) { const c = modalCancel; modalCancel = null; c(); } }
modalBg.addEventListener('pointerdown', (e) => { if (e.target === modalBg && !modalCancel) closeModal(); });

/* ---------- files ---------- */
const safeName = (s) => (String(s || 'animation').replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'animation').slice(0, 60);
async function saveFile(name, data) {
  let dl = null;
  const hasClaude = !!(window.claude && window.claude.use);
  try { if (hasClaude) dl = await window.claude.use('downloads'); } catch (e) { dl = null; }
  if (dl) {
    try { await dl.save({ filename: name, data }); toast('Saved ' + name); return true; }
    catch (err) {
      if (err && err.code === 'declined') return false;
      if (err && err.code === 'rejected_extension') toast('This view can’t save .' + name.split('.').pop() + ' files.');
      else toast('Could not save the file' + (err && err.message ? ': ' + err.message : '.'));
    }
    return false;
  }
  if (hasClaude) { toast('Saving files is not available in this view.'); return false; }
  let downloadTicket=null;
  if(desktopCloseBridge?.prepareDownload&&desktopCloseBridge?.downloadResult){
    try{downloadTicket=await desktopCloseBridge.prepareDownload(name);}catch(_){toast('Could not start the desktop save.');return false;}
  }
  const blob = data instanceof Blob ? data : new Blob([data]);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  if(downloadTicket!==null){try{return !!await desktopCloseBridge.downloadResult(downloadTicket);}catch(_){return false;}}
  return true;
}
// Call the system picker directly from the click/shortcut, while user activation is live.
function nativeProjectPickerAvailable(){return window.isSecureContext&&typeof window.showSaveFilePicker==='function'&&!document.body.classList.contains('oskyn-mobile')&&!desktopCloseBridge&&!window.claude?.use;}
async function saveProjectWithPicker(options){
  const project=projectSession().items.find(p=>p.id===S.projects.active),doc=S.doc;syncProjectName(project);
  let handle;
  try{
    handle=await window.showSaveFilePicker({id:'oskyn-project',suggestedName:project.fileHandle?.name||safeName(project.name||doc.name)+'.oskyn.json',startIn:project.fileHandle||'documents',types:[{description:'oskyn project',accept:{'application/json':['.json']}}]});
  }catch(error){if(error.name!=='AbortError')toast('Could not open Save As. '+(error.message||''));return false;}
  if(S.projects.active!==project.id||S.doc!==doc){toast('Project changed while choosing a file. Save the current project again.');return false;}
  exitAllSyms();
  const name=handle.name.replace(/\.oskyn\.json$/i,'').replace(/\.json$/i,'')||project.name;
  if(S.doc.name!==name){pushUndo();S.doc.name=name;syncProjectName(project);refreshAll();renderProjectButtons();}
  const writeOptions={...options,fileHandle:handle};
  const ok=await saveProjectFile(writeOptions);
  if(options?.keepDirty)options.savedSerial=writeOptions.savedSerial;
  if(ok)project.fileHandle=handle;
  return ok;
}
async function writeProjectHandle(handle,data){
  let stream;
  try{stream=await handle.createWritable();await stream.write(data);await stream.close();toast('Saved '+handle.name);return true;}
  catch(error){try{await stream?.abort();}catch(_){}toast('Project was not saved. '+(error.message||''));return false;}
}
// Desktop uses the browser/native Save As path without an extra naming form.
function saveProject(options){
  if(nativeProjectPickerAvailable())return saveProjectWithPicker(options);
  if(!document.body.classList.contains('oskyn-mobile'))return saveProjectFile(options);
  return new Promise(resolve=>{queueMicrotask(()=>{
  exitAllSyms();const project=projectSession().items.find(p=>p.id===S.projects.active);syncProjectName(project);
  let settled=false;
  const body=openModal('Save project','<label for="saveProjectName">Project name</label><input id="saveProjectName" type="text" maxlength="60" autocomplete="off"><p>Save with the current name or choose a new one. Your browser or save dialog controls whether an existing file is replaced.</p>',[
    {label:'Cancel'},
    {label:'Save',primary:true,keep:true,fn:()=>{
      const name=$('#saveProjectName').value.trim();if(!name){$('#saveProjectName').focus();return;}
      settled=true;closeModal();
      if(S.doc.name!==name){pushUndo();S.doc.name=name;syncProjectName(project);refreshAll();renderProjectButtons();}
      resolve(saveProjectFile(options));
    }}
  ]);
  modalCancel=()=>{if(!settled)resolve(false);};
  const input=body.querySelector('input');input.value=project.name||S.doc.name||'Untitled';input.focus({preventScroll:true});input.select();
  input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();$('#mFoot .primary').click();}});
});});}

function saveProjectFile(options) {
  exitAllSyms();
  const savedProject=S.projects?.active,savedDoc=S.doc,savedSerial=S.changeSerial||0;
  if(options?.keepDirty)options.savedSerial=savedSerial;
  const activeProject=S.projects?.items.find(p=>p.id===S.projects.active);if(activeProject)syncProjectName(activeProject);
  const name = safeName(activeProject?.name||S.doc.name);
  if (window.kroganSyncProjectPalette) window.kroganSyncProjectPalette();
  if (missingMedia().images + missingMedia().sounds) toast('Warning: some images or sounds are missing from this project (they couldn’t be restored after reload), so they will not be in the saved file.');
  const data=JSON.stringify({app:'oskyn',version:PROJECT_VERSION,appVersion:APP_VERSION,saved:new Date().toISOString(),doc:S.doc});
  const saving=options?.fileHandle?writeProjectHandle(options.fileHandle,data):saveFile(name+'.oskyn.json',data);
  return saving.then((ok) => {
    if(ok&&!(options&&options.keepDirty)){
      if(savedProject&&S.projects?.active!==savedProject){
        const p=S.projects.items.find(p=>p.id===savedProject);if(p&&p.serial===savedSerial)p.dirty=false;
        notifyDesktopDirty();renderProjectButtons();
      }else if((savedProject?S.projects?.active===savedProject:S.doc===savedDoc)&&(S.changeSerial||0)===savedSerial)clearDirty();
    }
    return !!ok;
  });
}
/* Open projects live only in memory. Saving remains explicit. */
function projectSession(){
  if(!S.projects)S.projects={active:uid(),items:[],signature:''};
  const ps=S.projects;
  if(!ps.items.length)ps.items.push({id:ps.active,name:S.doc.name||'Project 1',documentName:S.doc.name,dirty:unsaved});
  return ps;
}
function syncProjectName(p){
  if(p.documentName!==S.doc.name){p.name=S.doc.name||'Untitled';p.documentName=S.doc.name;}
}
function inactiveProjectsDirty(){return !!S.projects?.items.some(p=>p.id!==S.projects.active&&p.dirty);}
function anyProjectsDirty(){return unsaved||inactiveProjectsDirty();}
function captureProject(){
  stopPlay();if(REC.armed)recordSetArmed(false);endTextEdit(true);
  if(S.pen)finishPen(false);
  mirrorCancel();S.drag=null;S.draw=null;editGesture=false;
  const ps=projectSession(),p=ps.items.find(p=>p.id===ps.active);syncProjectName(p);
  const entries=S.edit.map(({sym,frame,layerId,timelineLeft,timelineTop})=>({sym,frame,layerId,timelineLeft,timelineTop}));
  const path=unwind(),doc=clone(S.doc);rewind(path);
  entries.forEach((entry,i)=>Object.assign(S.edit[i],entry));
  Object.assign(p,{dirty:unsaved,serial:S.changeSerial||0,doc,entries,frame:S.frame,layerId:S.layerId,sel:clone(S.sel),nodeSel:clone(S.nodeSel),kNodeSelection:clone(S.kNodeSelection||[]),multiNodeRefs:clone(S.multiNodeRefs||[]),fsel:clone(S.fsel||null),view:{...S.view},autoFit:S.autoFit,onion:clone(S.onion),tool:S.tool,history:H.stack.slice(),redo:H.redo.slice(),left:tlScroll.scrollLeft,top:tlScroll.scrollTop,starHudOffsets:new Map(S.starHudOffsets||[])});
  return p;
}
function switchProject(id){
  const ps=projectSession();if(id===ps.active)return;
  const target=ps.items.find(p=>p.id===id);if(!target?.doc)return;
  captureProject();ps.active=id;
  loadDoc(clone(target.doc));
  rewind(target.entries.map(e=>e.sym));target.entries.forEach((entry,i)=>{if(S.edit[i])Object.assign(S.edit[i],entry);});
  S.frame=clamp(target.frame,0,S.doc.frames-1);S.layerId=target.layerId;
  S.sel=clone(target.sel);S.nodeSel=clone(target.nodeSel);S.kNodeSelection=clone(target.kNodeSelection);S.fsel=clone(target.fsel);
  S.view={...target.view};S.autoFit=target.autoFit;S.onion=clone(target.onion);S.starHudOffsets=new Map(target.starHudOffsets);
  H.stack=target.history.slice();H.redo=target.redo.slice();
  setTool(target.tool);S.multiNodeRefs=clone(target.multiNodeRefs||[]);S.changeSerial=target.serial||0;unsaved=target.dirty;$('#mFile').classList.toggle('dirty',unsaved);notifyDesktopDirty();
  pruneSel();updateCrumb();refreshAll();renderLibrary(true);updateZoom();
  tlScroll.scrollLeft=target.left;tlScroll.scrollTop=target.top;renderProjectButtons();
}
function openProjectDoc(doc,fileName){
  const ps=projectSession();captureProject();
  const p={id:uid(),name:fileName||doc.name||'Untitled',documentName:doc.name,dirty:false};ps.items.push(p);ps.active=p.id;
  loadDoc(doc);renderLibrary(true);renderProjectButtons();notifyDesktopDirty();
}
function resetNewProjectFill(){S.style.fill='#89FF00';S.style.fillOn=false;}
function newOpenProject(){resetNewProjectFill();const ps=projectSession(),d=C.mkDoc();let n=ps.items.length+1;while(ps.items.some(p=>p.name==='Project '+n))n++;d.name='Project '+n;openProjectDoc(d);}
async function saveAllProjectsBeforeClose(){
  const ps=projectSession();captureProject();
  const pending=ps.items.filter(p=>p.dirty).map(p=>({id:p.id,serial:p.serial}));let count=0;
  for(const p of pending){
    if(!ps.items.some(x=>x.id===p.id))return {ok:false,count};
    switchProject(p.id);
    const options={keepDirty:true};
    if((S.changeSerial||0)!==p.serial||!await saveProject(options))return {ok:false,count};
    p.serial=options.savedSerial; // A name chosen in the save dialog belongs to this saved revision.
    count++;captureProject();
  }
  const changed=ps.items.some(p=>p.dirty&&!pending.some(x=>x.id===p.id&&x.serial===p.serial));
  return {ok:!changed,count};
}
async function closeOpenProject(id,save){
  const ps=projectSession();if(!ps.items.some(p=>p.id===id))return;
  if(save){
    switchProject(id);
    if(!await saveProject()){toast('Project stays open because it was not saved.');return;}
    const saved=ps.items.find(p=>p.id===id);
    if(saved&&(ps.active===id?unsaved:saved.dirty)){toast('Project changed during saving and stays open. Save the latest changes before closing.');return;}
  }
  if(ps.active===id){
    const index=ps.items.findIndex(p=>p.id===id),other=ps.items[index-1]||ps.items[index+1];
    if(other)switchProject(other.id);else newOpenProject();
  }
  ps.items=ps.items.filter(p=>p.id!==id);renderProjectButtons();notifyDesktopDirty();
}
function askCloseProject(id){
  const ps=projectSession(),p=ps.items.find(p=>p.id===id);if(!p)return;
  if(id===ps.active){endTextEdit(true);if(S.pen)finishPen(false);}
  if(id===ps.active)syncProjectName(p);
  openModal('Close '+p.name+'?',
    '<p>Save this project before closing? Unsaved changes will be lost if you choose “Don’t save”.</p>',
    [{label:'Cancel'},{label:'Don’t save',fn:()=>closeOpenProject(id,false)},{label:'Save',primary:true,fn:()=>closeOpenProject(id,true)}]);
}
function toggleProjectMenu(open){
  const button=$('#projectToggle'),box=$('#projectButtons');
  const expanded=typeof open==='boolean'?open:button.getAttribute('aria-expanded')!=='true';
  box.hidden=!expanded;button.setAttribute('aria-expanded',String(expanded));
  button.title=expanded?'Close projects menu':'Open projects menu';button.setAttribute('aria-label',button.title);
}
$('#projectToggle').addEventListener('click',()=>toggleProjectMenu());
$('#projectDrawer').addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('#projectButtons').hidden){e.stopPropagation();toggleProjectMenu(false);$('#projectToggle').focus();}});
function renderProjectButtons(){
  if(!S.doc)return;
  const ps=projectSession(),active=ps.items.find(p=>p.id===ps.active);
  syncProjectName(active);active.dirty=unsaved;
  const signature=JSON.stringify([ps.active,ps.items.map(p=>[p.id,p.name,p.dirty])]);
  if(signature===ps.signature)return;ps.signature=signature;
  const box=$('#projectButtons');if(!box)return;
  $('#projectDrawer').style.setProperty('--project-handle-size',(40+ps.items.length*28)+'px');
  box.replaceChildren();
  for(const p of ps.items){
    const row=document.createElement('div');row.className='project-row';
    const b=document.createElement('button');b.type='button';b.textContent=p.name+(p.dirty?' *':'');b.title=p.name+(p.dirty?' — unsaved changes':'');b.dataset.project=p.id;b.setAttribute('aria-pressed',String(p.id===ps.active));b.addEventListener('click',()=>switchProject(p.id));row.appendChild(b);
    const close=document.createElement('button');close.type='button';close.className='project-close';close.textContent='×';close.title='Close '+p.name;close.setAttribute('aria-label','Close '+p.name);close.addEventListener('click',()=>askCloseProject(p.id));row.appendChild(close);box.appendChild(row);
  }
  const actions=document.createElement('div');actions.className='project-actions';
  for(const [label,title,fn] of [['+','New project',newOpenProject],['Open…','Open another project',pickFile]]){const b=document.createElement('button');b.type='button';b.textContent=label;b.title=title;b.addEventListener('click',fn);actions.appendChild(b);}
  box.appendChild(actions);
}

function loadDoc(doc) {
  mirrorCancel();
  if (REC.armed) recordSetArmed(false);
  recordAudioReset();
  skeletonAimClear();SK.zoneRig=null;$('#bonePoseGallery').hidden=true;SK.poseOpen=null;SK.menuLock=null;
  S.edit = []; updateCrumb();
  doc.lib = doc.lib || {}; doc.sounds = doc.sounds || {}; doc.images = doc.images || {};
  clearTimeout(SK.badgeTimer);SK.badgeTimer=0;SK.rigidPick=null;SK.angleEdit=null;SK.angleHover=null;SK.baseline.clear();SK.placeReady=false;SK.add=false;SK.binding=false;SK.bindTarget=null;SK.active=null;SK.hover=null;SK.dismissed=null;SK.actionDrag=null;S.drag=null;
  S.doc = doc; C.setLib(doc.lib); C.setImages(doc.images); persistSounds(); persistImages(); sndSig = null; libSig = ''; autosaveWarned = false; clearDirty(); S.frame = 0; S.sel = []; S.nodeSel = null; S.pen = null; S.draw = null;
  S.changeSerial=0;S.fsel=null;S.kNodeSelection=[];S.multiNodeRefs=[];
  S.layerId = doc.layers[doc.layers.length - 1].id;
  if(onionPins().length)S.onion.on=true;
  H.stack = []; H.redo = [];
  stopPlay();
  buildLayerList(); fitView(); refreshAll();
}
function updateCrumb() {
  const c = $('#crumb');
  c.classList.toggle('on', S.edit.length > 0);
  if (!S.edit.length) return;
  $('#crumbPath').textContent = 'Scene 1 › ' + S.edit.map((e) => e.sym.split('/').pop()).join(' › ');
}
function enterSym(sym) {
  if (REC.armed) recordSetArmed(false);
  if (S.playing) stopPlay();
  // Remember the parent timeline viewport before switching to the symbol.
  const parentTimelineLeft = tlScroll.scrollLeft;
  const parentTimelineTop = tlScroll.scrollTop;
  if (!enterSymRaw(sym)) { protest('That symbol is not in the library.'); return; }
  clearProtest();
  const parentEntry = S.edit[S.edit.length - 1];
  parentEntry.timelineLeft = parentTimelineLeft;
  parentEntry.timelineTop = parentTimelineTop;
  S.frame = 0; S.layerId = layers()[layers().length - 1].id; S.sel = []; S.nodeSel = null; S.pen = null; S.draw = null;
  const contents=layers().filter(l=>l.visible).flatMap(l=>C.evalLayerObjs(l,0).map(o=>({l,o})));
  if(contents.length===1&&contents[0].o.arrow&&!contents[0].l.locked){
    const {l,o}=contents[0];
    S.layerId=l.id;S.sel=[{lid:l.id,id:o.id}];setTool('select');
  }
  buildLayerList(); fitView(); refreshAll(); updateCrumb();
  if (S.doc.frames === 1 && !enterSym.hinted) { enterSym.hinted = true; toast('This symbol has 1 frame. Press F5 (or + Frame) to add frames, then F6 for keyframes, to animate it.'); }
}
function exitSym() {
  if (REC.armed) recordSetArmed(false);
  if (!S.edit.length) return;
  if (S.playing) stopPlay();
  const e = exitSymRaw();
  S.frame = clamp(e.frame, 0, S.doc.frames - 1); S.layerId = getLayer(e.layerId) ? e.layerId : layers()[layers().length - 1].id; S.sel = []; S.nodeSel = null;
  buildLayerList(); fitView(); refreshAll(); updateCrumb();
  // Restore the parent level and place its saved playhead near the viewport center.
  // The saved horizontal scroll is a fallback when the timeline is too short to center.
  requestAnimationFrame(() => {
    const rulerWidth = $('#tlLayers').offsetWidth;
    const available = Math.max(0, tlScroll.clientWidth - rulerWidth);
    const playheadX = rulerWidth + (S.frame + 0.5) * CW;
    const centeredLeft = playheadX - rulerWidth - available / 2;
    const maxLeft = Math.max(0, tlScroll.scrollWidth - tlScroll.clientWidth);
    tlScroll.scrollLeft = Math.max(0, Math.min(maxLeft, centeredLeft));
    // Keep the saved viewport for short timelines where centering is impossible.
    if (maxLeft === 0) tlScroll.scrollLeft = e.timelineLeft || 0;
    tlScroll.scrollTop = e.timelineTop || 0;
  });
}
function exitAllSyms() { while (S.edit.length) exitSym(); }
function newDoc() {
  resetNewProjectFill();
  const d = C.mkDoc();
  d.name = 'Untitled';
  loadDoc(d);
}
function confirmReplace(what, go) {
  openModal(what, '<p>This replaces your current animation. Use <b>File → Save project</b> first if you want to keep it.</p>', [{ label: 'Cancel' }, { label: 'Replace', primary: true, fn: go }]);
}
$('#fileIn').addEventListener('change', async (e) => {
  const files = Array.from(e.target.files||[]);
  e.target.value = '';
  for(const file of files)await openFile(file);
});
async function openFile(file) {
  let buf;
  try { buf = await file.arrayBuffer(); } catch (err) { toast('Could not read that file.'); return; }
  if (isImageFile(file)) { await importImages([file]); return; }
  if (/^audio\//.test(file.type) || /\.(mp3|wav|ogg|m4a)$/i.test(file.name)) { const n = await addSoundFile(file); if (n) toast('Added sound ' + n); return; }
  const u = new Uint8Array(buf);
  if ((u[0] === 0x50 && u[1] === 0x4b) || (u[0] === 0xd0 && u[1] === 0xcf)) return importFLAFile(buf, file.name);
  try {
    const j = JSON.parse(new TextDecoder().decode(u));
    const doc = j.doc || j;
    if (!doc || !Array.isArray(doc.layers)) throw new Error('x');
    if (j.version > PROJECT_VERSION) toast('This project was saved by a newer oskyn (' + (j.appVersion || 'v' + j.version) + '). Some things may not load correctly.');
    C.normalizeDoc(doc);
    const fileName=file.name.replace(/\.[^.]+$/, '').replace(/\.(flashcraft|onionskyn|oskyn)$/i, '');
    if (!doc.name) doc.name = fileName;
    openProjectDoc(doc,fileName); toast('Opened ' + file.name);
  } catch (err) { toast('That file is not an oskyn project or a .fla.'); }
}
async function importFLAFile(buf, fname) {
  if (typeof JSZip === 'undefined') { openModal('FLA import unavailable', '<p>The ZIP library did not load, so .fla files can’t be read in this view. Check your connection and reload.</p>'); return; }
  openModal('Importing ' + fname, '<p>Reading the document…</p>', [{ label: 'Close' }]);
  await new Promise((r) => setTimeout(r, 30));
  try {
    const { doc, report } = await C.importFLA(buf);
    doc.name = fname.replace(/\.[^.]+$/, '');
    openProjectDoc(doc);
    const notes = [];
    const plural = (n, s) => n + ' ' + s + (n === 1 ? '' : 's');
    if (report.animatedSyms.length) notes.push(plural(report.animatedSyms.length, 'animated symbol') + ' imported with their inner timelines (e.g. ' + report.animatedSyms.slice(0, 3).join(', ') + '); they play on their own.');
    if (report.gradient) notes.push(plural(report.gradient, 'gradient fill') + ' imported as real gradients.');
    if (report.textCount) notes.push(plural(report.textCount, 'text field') + ' imported as editable text; fonts not installed on this device fall back to a similar one.');
    if (report.buttons) notes.push(plural(report.buttons, 'button') + ' shown in the Up state.');
    if (report.scripts) notes.push('JavaScript in ' + plural(report.scripts, 'frame') + ' was imported (marked “a” on the timeline). It runs in ▶ Preview and the HTML export, never in the editor. Scripts that need CreateJS features beyond MovieClip basics, events, text and Ticker, or that load files, may report errors in Preview.');
    if (report.sounds) notes.push(plural(report.sounds, 'sound') + ' imported' + (report.soundFrames ? ' (' + plural(report.soundFrames, 'timeline sound') + ' marked ♪)' : '') + '. Sounds play in ▶ Preview and the HTML export; ordinary editor playback stays silent; enable ♪ Audio with Record to hear timeline sounds while holding Q.' + (report.soundMissing ? ' ' + plural(report.soundMissing, 'sound') + ' could not be read.' : ''));
    if (report.images) notes.push(plural(report.images, 'bitmap image') + ' imported' + (report.bitmapMissing ? ' (' + report.bitmapMissing + ' could not be read)' : '') + '.');
    if (report.bitmap) notes.push(plural(report.bitmap, 'bitmap fill') + ' skipped (only placed images are imported).');
    if (report.tlf) notes.push(plural(report.tlf, 'TLF text field') + ' skipped.');
    if (report.mask) notes.push(plural(report.mask, 'mask layer') + ' imported' + (report.masked ? ' with ' + plural(report.masked, 'masked layer') : '') + '. Mask shapes appear as a faint blue overlay in the editor and clip the layers below them in Preview and exports.');
    if (report.guide) notes.push(plural(report.guide, 'guide layer') + ' skipped; tweens along motion guides run in a straight line.');
    if (report.motionObject) notes.push(plural(report.motionObject, 'new-style motion tween') + ' kept as still frames (only classic and shape tweens import).');
    if (report.missing) notes.push(plural(report.missing, 'symbol instance') + ' referenced a missing library item.');
    if (report.scenes > 1) notes.push(report.scenes + ' scenes were joined into one timeline, as Flash does when it publishes. Each scene starts at a marked keyframe (S on the timeline; jump to one from the Doc tab), and gotoAndPlay(\"Scene name\", 1) works.');
    if (report.instScripts) notes.push(plural(report.instScripts, 'script') + ' on clips and buttons imported (see the Script box in the Object tab).');
    if (report.lang) notes.push('Scripts look like ' + report.lang.replace(' (detected)', '') + ', so this document is set to run them through the ActionScript 1/2 layer (Doc tab, Scripts). Unsupported commands are reported once in Preview.');
    if (report.lang && !report.instScripts && report.buttons) notes.push('This file has buttons but no button scripts. If it was re-saved in a recent Animate, Animate drops on (release) handlers when it converts old files to ActionScript 3. Paste the original handlers into each button’s Script box.');
    if (report.truncated) notes.push('The scenes add up to ' + report.truncated + ' frames; only the first 900 are kept.');
    const body = '<p><b>' + doc.w + ' × ' + doc.h + '</b> at ' + doc.fps + ' fps, ' + plural(doc.layers.length, 'layer') + ', ' + plural(doc.frames, 'frame') + '.</p>' +
      (notes.length ? '<p>Import notes:</p><ul>' + notes.map((n) => '<li>' + n.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</li>').join('') + '</ul>' : '<p>Everything in this file imported cleanly.</p>');
    openModal('Imported ' + fname, body, [{ label: 'Done', primary: true }]);
  } catch (err) {
    const m = err && err.message, det = String(err && err.detail || '').replace(/&/g, '&amp;').replace(/</g, '&lt;');
    const msg = m === 'legacy' ? '<p>This is a legacy binary FLA (Flash CS4 or older). In Flash or Animate choose <b>File → Save As</b>, pick the <b>Flash CS5/CS6</b> or current Animate <b>.fla</b> format, then import that copy.</p><p class="hint">Heads-up: recent versions of Animate convert old ActionScript 1/2 files to ActionScript 3 when they re-save them, which drops button handlers such as on (release). Keep the original file so you can copy those scripts across.</p>'
      : m === 'nodom' ? '<p>The archive opened, but it has no <code>DOMDocument.xml</code>. What it contains:</p><p><code>' + det + '</code></p>'
      : m === 'notzip' ? '<p>This file is not a readable ZIP archive.</p><p class="hint">' + det + '</p>'
      : m === 'badxml' ? '<p>The document XML could not be parsed.</p><p class="hint">' + det + '</p>'
      : '<p>Unexpected problem while reading the file:</p><p><code>' + String(m || err).replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</code></p>';
    openModal('Could not import ' + fname, msg);
  }
}
function pickFile() { $('#fileIn').click(); }
const stageWrap = $('#stagewrap');
['dragenter', 'dragover'].forEach((ev) => window.addEventListener(ev, (e) => { if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) { e.preventDefault(); $('#drop').classList.add('on'); } }));
['dragleave', 'drop'].forEach((ev) => window.addEventListener(ev, async (e) => { if (ev === 'drop') { e.preventDefault(); const fl = Array.from((e.dataTransfer && e.dataTransfer.files) || []); const imgs = fl.filter(isImageFile); if (imgs.length > 1 && imgs.length === fl.length) importImages(imgs); else for(const file of fl)await openFile(file); } if (ev === 'drop' || e.target === document.documentElement || !e.relatedTarget) $('#drop').classList.remove('on'); }));

/* ---------- export ---------- */
const tickMs = (ms) => new Promise((r) => setTimeout(r, ms || 0));
function outputSVG(doc,frame){
  try{return C.frameSVG(outputDocument(doc),frame);}
  finally{C.setLib(S.doc.lib);C.setSkeletonScope(S.doc.layers);}
}
function renderFrameCanvas(t, scale, o) {
  o = o || {};
  const d = S.doc, c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(d.w * scale)); c.height = Math.max(1, Math.round(d.h * scale));
  const x = c.getContext('2d', { willReadFrequently: true });
  x.scale(c.width / d.w, c.height / d.h);
  if (!o.transparent) { x.fillStyle = d.bg; x.fillRect(0, 0, d.w, d.h); }
  if (!o.sheet && o.useCamera!==false) x.transform(...C.cameraMatrix(d,t));
  drawFrameObjs(x, t);
  return c;
}
const toBlob = (c, type, q) => new Promise((res) => c.toBlob(res, type, q));

/* player HTML: opts = { debug, sound, loop, center, resp, fill, controls, bg, hidden, pack } */
function buildPlayer(opts) {
  opts = opts || {};
  const sound = opts.sound !== false, loop = opts.loop !== false, center = opts.center || 'both', resp = opts.resp || 'none', fill = opts.fill === 'fill';
  const controls = opts.controls !== false, zip = opts.pack === 'zip', bgMode = opts.bg || 'stage';
  const core = document.getElementById('fcCore').textContent.replace(/<\/script/gi, '<\\/script');
  const rtm = document.getElementById('fcRuntime').textContent.replace(/<\/script/gi, '<\\/script');
  let d = outputDocument(opts.doc || S.doc);
  if (opts.hidden || bgMode === 'transparent') {
    d = JSON.parse(JSON.stringify(d, sound ? undefined : noSounds));
    if (opts.hidden) { d.layers.forEach((l) => { l.visible = true; }); for (const k of Object.keys(d.lib || {})) d.lib[k].layers.forEach((l) => { l.visible = true; }); }
    if (bgMode === 'transparent') d.bg = 'transparent';
  }
  const data = JSON.stringify(d, sound ? undefined : noSounds).replace(/</g, '\\u003c');
  const title = String(d.name || 'Animation').replace(/[&<>"]/g, '');
  // Wheel events in the sandbox do not bubble to the editor window.
  const wheelGuard = opts.preview ? `window.addEventListener('wheel', ${preventPageWheelZoom.toString()}, {capture:true, passive:false});` : '';
  const boot = `(function(){
${wheelGuard}
var doc=window.FC_DOC||JSON.parse(document.getElementById('fcDoc').textContent);
var cv=document.getElementById('cv'),btn=document.getElementById('pp'),bar=document.getElementById('bar'),ctl=document.getElementById('ctl'),err=document.getElementById('err');
var DEBUG=${opts.debug ? 'true' : 'false'},RESP='${resp}',FILL=${fill},CONTROLS=${controls};
var rt=FCRuntime.create(doc,cv,{loop:${loop},onURL:function(u,w){if(DEBUG){var m='getURL: '+u;try{parent.postMessage({fcErr:m},'*')}catch(e){}err.textContent=m;err.style.display='block';}else{try{window.open(u,w||'_self')}catch(e){}}},onError:function(m){if(window.console)console.error(m);if(DEBUG){try{parent.postMessage({fcErr:m},'*')}catch(e){}err.textContent=m;err.style.display='block';}}});
window.__rt=rt;rt.start();
if(rt.hasScripts||!CONTROLS){ctl.style.display='none';}
if(!rt.hasScripts){
 var tg=function(){var p=!rt.isPaused();rt.setPaused(p);btn.textContent=p?'Play':'Pause';};
 btn.onclick=tg;cv.onclick=tg;
 bar.max=Math.max(0,doc.frames-1);bar.oninput=function(){rt.setPaused(true);btn.textContent='Play';rt.scrub(+bar.value);};
 setInterval(function(){if(!rt.isPaused())bar.value=rt.root.currentFrame;},100);
 document.addEventListener('keydown',function(e){if(e.key===' '){e.preventDefault();tg();}});
}
function fit(){
 if(${!!opts.preview}){
   var width=window.innerWidth,height=Math.max(1,window.innerHeight-ctl.offsetHeight);
   var scale=Math.min(width/doc.w,height/doc.h);
   cv.style.width=doc.w*scale+'px';
   cv.style.height=doc.h*scale+'px';
   ctl.style.width=Math.max(300,doc.w*scale)+'px';
   ctl.style.maxWidth='100%';
   rt.setRenderScale(Math.min(scale*Math.min(window.devicePixelRatio||1,3),8192/Math.max(doc.w,doc.h),Math.sqrt(16e6/(doc.w*doc.h))));
   return;
 }
 if(RESP==='none')return;
 var vw=document.documentElement.clientWidth,vh=window.innerHeight-(ctl.style.display==='none'?0:46),s;
 if(RESP==='width')s=vw/doc.w;else if(RESP==='height')s=vh/doc.h;else s=FILL?Math.max(vw/doc.w,vh/doc.h):Math.min(vw/doc.w,vh/doc.h);
 cv.style.maxWidth='none';cv.style.width=Math.round(doc.w*s)+'px';
}
window.addEventListener('resize',fit);fit();
})();`;
  const al = center === 'both' || center === 'h' ? 'center' : 'flex-start', jc = center === 'both' || center === 'v' ? 'center' : 'flex-start';
  const pageBg = bgMode === 'page' ? (/^(#[0-9a-f]{3,8}|transparent)$/i.test(String(d.bg)) ? d.bg : '#FFFFFF') : bgMode === 'transparent' ? 'transparent' : '#1b1f2a';
  const flat = resp !== 'none';
  const css = 'html,body{margin:0;background:' + pageBg + ';color:#e8ebf3;font:14px system-ui,sans-serif;min-height:100%}body{display:flex;flex-direction:column;align-items:' + al + ';justify-content:' + jc + ';gap:' + (flat ? 0 : 10) + 'px;padding:' + (flat ? 0 : 12) + 'px;box-sizing:border-box;min-height:100vh' + (flat && fill ? ';overflow:hidden' : '') + '}canvas{display:block;max-width:100%;height:auto;' + (bgMode === 'stage' ? 'box-shadow:0 6px 24px rgba(0,0,0,.45);' : '') + 'touch-action:manipulation}.c{display:flex;gap:10px;align-items:center;width:min(' + d.w + 'px,100%);' + (flat ? 'padding:6px 10px;box-sizing:border-box;' : '') + '}.c input{flex:1}button{height:30px;padding:0 14px;border-radius:6px;border:1px solid #4a5370;background:#2a3040;color:inherit}#err{display:none;position:fixed;left:8px;right:8px;bottom:8px;background:#5b1620;color:#ffd9de;padding:6px 10px;border-radius:6px;font:12px ui-monospace,monospace}';
  const bodyHtml = '<canvas id="cv" style="width:' + d.w + 'px"></canvas><div class="c" id="ctl"><button id="pp">Pause</button><input id="bar" type="range" min="0" value="0" aria-label="Frame"></div><div id="err"></div>\n';
  const head = '<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>' + title + '</title>\n<style>' + css + '</style></head>\n';
  if (zip) {
    return { html: head + '<body>' + bodyHtml + '<script src="libs/onionskyn-core.js"><\/script>\n<script src="libs/onionskyn-runtime.js"><\/script>\n<script src="animation.js"><\/script>\n<script src="main.js"><\/script></body></html>\n', core, rtm, boot, anim: 'window.FC_DOC=' + data + ';\n' };
  }
  return { html: head + '<body>' + bodyHtml + '<script id="fcDoc" type="application/json">' + data + '<\/script>\n<script>' + core + '<\/script>\n<script>' + rtm + '<\/script>\n<script>' + boot + '<\/script></body></html>\n' };
}
function buildPlayerHTML(debug, withSound) { return buildPlayer({ debug: !!debug, sound: withSound !== false }).html; }
let previewDocument=null;
function symbolPreviewDocument(){
  const sym=S.edit.at(-1)?.sym;if(!sym)return null;
  const doc=clone(S.doc);delete doc.camera;doc.name=sym;doc.lib[sym].layers=clone(S.doc.layers);doc.lib[sym].frames=S.doc.frames;
  // Fit the symbol's key poses without changing any editor coordinates or bindings.
  const frames=new Set([0,...layers().flatMap(l=>l.kfs.map(k=>k.f))]);let bounds=null;
  for(const f of frames)for(const {objs} of C.evalDoc(S.doc,f))for(const o of objs){const b=worldBounds(o);if(b)bounds=bounds?{x0:Math.min(bounds.x0,b.x0),y0:Math.min(bounds.y0,b.y0),x1:Math.max(bounds.x1,b.x1),y1:Math.max(bounds.y1,b.y1)}:{...b};}
  const b=bounds||{x0:-50,y0:-50,x1:50,y1:50},scale=Math.min(1,Math.max(1,doc.w-48)/Math.max(1,b.x1-b.x0),Math.max(1,doc.h-48)/Math.max(1,b.y1-b.y0));
  const layer=C.mkLayer('Symbol preview');layer.kfs[0].objs=[{id:'symbol-preview',kind:'clip',sym,mode:'loop',first:0,op:1,t:{x:doc.w/2-(b.x0+b.x1)/2*scale,y:doc.h/2-(b.y0+b.y1)/2*scale,sx:scale,sy:scale,r:0}}];doc.layers=[layer];return doc;
}
function previewHTML(doc){
  return buildPlayer({debug:true,sound:true,resp:'both',preview:true,doc}).html;
}
function openSymbolPreview(){
  if(!S.edit.length)return;
  if(S.playing)stopPlay();if(REC.armed)recordSetArmed(false);endTextEdit(true);
  previewDocument=symbolPreviewDocument();$('#prevTitle').textContent='Preview · '+S.edit.at(-1).sym;
  $('#prevErr').textContent='';hideGradientPopup();$('#prev').classList.add('on');$('#prevFrame').setAttribute('allow','autoplay');
  $('#prevFrame').srcdoc=previewHTML(previewDocument);
}
function openPreview() {
  previewDocument=null;$('#prevTitle').textContent='Preview';
  exitAllSyms();
  if (S.playing) stopPlay();
  const fr = $('#prevFrame');
  $('#prevErr').textContent = '';
  hideGradientPopup();$('#prev').classList.add('on');
  fr.setAttribute('allow', 'autoplay');
  fr.srcdoc = previewHTML(S.doc);
}
window.addEventListener('message', (e) => {
  const fr = $('#prevFrame');
  if (e.source === fr.contentWindow && e.data && e.data.fcErr) { $('#prevErr').textContent = String(e.data.fcErr).slice(0, 200); logPush(FCLOG.errs, 'preview: ' + e.data.fcErr); }
});

/* ---------- export dialog (settings per format, remembered) ---------- */
const LS_EXP = 'flashcraft.export';
const XFMT = [{ id: 'html', n: 'HTML5 player', d: '.html or .zip' }, { id: 'gif', n: 'Animated GIF', d: '.gif' }, { id: 'img', n: 'Image (this frame)', d: 'PNG, JPEG, SVG' }, { id: 'seq', n: 'Image sequence', d: '.zip of frames' }, { id: 'sheet', n: 'Sprite sheet', d: 'Single PNG' }, { id: 'vid', n: 'Video', d: 'WebM or MP4' }];
const xDefaults = () => ({
  fmt: 'html', name: '',
  html: { loop: true, hidden: false, center: 'both', resp: 'none', fill: 'fit', controls: true, sound: true, bg: 'stage', pack: 'single' },
  gif: { scale: 100, all: true, from: 1, to: 0, fps: 0, colors: 256, palette: 'global', dither: 'none', ditherAmt: 100, transp: false, matte: '#ffffff', loop: 'forever', loopN: 3 },
  img: { type: 'png', scale: 100, quality: 90, transp: false },
  sheet: { scale: 100, all: true, from: 1, to: 0, columns: 0, transp: true },
  seq: { type: 'png', scale: 100, quality: 90, transp: false, all: true, from: 1, to: 0, pad: 4 },
  vid: { scale: 100, span: 'all', from: 1, to: 0, start: 0, dur: 0, format: 'webm', quality: 'high', alpha: false, repeat: 1 }
});
let XS = null;
function loadXS() {
  const base = xDefaults();
  try {
    const raw = JSON.parse(sessionPrefs.getItem(LS_EXP) || 'null');
    if (raw && typeof raw === 'object') for (const k of Object.keys(base)) if (raw[k] !== undefined) base[k] = typeof base[k] === 'object' ? Object.assign(base[k], raw[k]) : raw[k];
  } catch (e) { /* defaults */ }
  return base;
}
function saveXS() { try { sessionPrefs.setItem(LS_EXP, JSON.stringify(XS)); } catch (e) { /* ignore */ } }
const xGet = (p) => { const a = p.split('.'); return a.length > 1 ? XS[a[0]][a[1]] : XS[a[0]]; };
const xSet = (p, v) => { const a = p.split('.'); if (a.length > 1) XS[a[0]][a[1]] = v; else XS[a[0]] = v; };
const xBase = () => safeName(XS.name || S.doc.name);
const fRow = (label, inner, when) => '<div class="xr"' + (when ? ' data-when="' + when + '"' : '') + '><span>' + label + '</span><div class="xc">' + inner + '</div></div>';
const fChk = (p, label, when, title) => '<div class="xr xchk"' + (when ? ' data-when="' + when + '"' : '') + '><span></span><div class="xc"><label class="chk"' + (title ? ' title="' + title + '"' : '') + '><input type="checkbox" data-s="' + p + '"> ' + label + '</label></div></div>';
const fNum = (p, min, max, w) => '<input type="number" data-s="' + p + '" min="' + min + '" max="' + max + '" step="1"' + (w ? ' style="width:' + w + 'px"' : '') + '>';
const fSel = (p, opts) => '<select data-s="' + p + '">' + opts.map((o) => '<option value="' + o[0] + '">' + o[1] + '</option>').join('') + '</select>';
const fSize = () => fRow('Size', '<input type="number" id="xw" data-size="w" min="1" max="8192" style="width:70px" aria-label="Width"> × <input type="number" id="xh" data-size="h" min="1" max="8192" style="width:70px" aria-label="Height"> px &nbsp;<input type="number" id="xp" data-size="p" min="5" max="800" style="width:60px" aria-label="Percent"> %');
const fRange = (k) => fChk(k + '.all', 'All frames') + fRow('Frame range', fNum(k + '.from', 1, 900, 64) + ' to ' + fNum(k + '.to', 0, 900, 64) + ' <span class="hint" style="margin:0">(0 = last)</span>', '!' + k + '.all');
function xBodyHTML(f) {
  const hasMR = typeof MediaRecorder !== 'undefined' && !!HTMLCanvasElement.prototype.captureStream;
  const vopts = [['webm', 'WebM (VP9)'], ['webm8', 'WebM (VP8)'], ['mp4', 'MP4 (H.264)']].filter((o) => hasMR && XMIME[o[0]]().length);
  if (f === 'html') return fChk('html.loop', 'Loop timeline')
    + fChk('html.hidden', 'Include hidden layers', null, 'Layers you have hidden in the editor are normally left out')
    + fRow('Centre stage', fSel('html.center', [['both', 'Both'], ['h', 'Horizontal'], ['v', 'Vertical'], ['none', 'Off']]))
    + fRow('Make responsive', fSel('html.resp', [['none', 'Off'], ['both', 'Both'], ['width', 'Fit width'], ['height', 'Fit height']]))
    + fRow('Scale mode', fSel('html.fill', [['fit', 'Fit in view'], ['fill', 'Fill visible area (crops)']]), 'html.resp=both')
    + fRow('Background', fSel('html.bg', [['stage', 'Stage colour on dark page'], ['page', 'Stage colour fills page'], ['transparent', 'Transparent']]))
    + fChk('html.controls', 'Show play / scrub controls', null, 'Hidden automatically when the animation has scripts')
    + fChk('html.sound', 'Include sounds', null) + '<p class="hint" id="xSndNote"></p>'
    + fRow('Package', fSel('html.pack', [['single', 'Single .html file'], ['zip', '.zip with separate files']]));
  if (f === 'gif') return fSize() + fRange('gif')
    + fRow('Frame rate', fNum('gif.fps', 0, 50, 64) + ' fps <span class="hint" style="margin:0">(0 = ' + S.doc.fps + ')</span>')
    + fRow('Colours', fSel('gif.colors', [['256', '256'], ['128', '128'], ['64', '64'], ['32', '32'], ['16', '16'], ['8', '8'], ['4', '4'], ['2', '2']]))
    + fRow('Palette', fSel('gif.palette', [['global', 'Global (for Discord)'], ['frame', 'Per Frame']]))
    + fRow('Dither', fSel('gif.dither', [['none', 'None'], ['diffusion', 'Diffusion'], ['pattern', 'Pattern']]) + ' ' + fNum('gif.ditherAmt', 0, 100, 60) + ' %', '')
    + fChk('gif.transp', 'Transparency') + fRow('Matte', '<input type="color" data-s="gif.matte" aria-label="Matte colour"> <span class="hint" style="margin:0">edge colour blended into semi-transparent pixels</span>', 'gif.transp')
    + fRow('Looping', fSel('gif.loop', [['forever', 'Forever'], ['once', 'Play once'], ['count', 'Repeat…']]) + ' ' + fNum('gif.loopN', 2, 99, 56) + ' times', '')
    + '<p class="hint">GIF frame timing is in hundredths of a second, so playback speed is rounded.</p>';
  if (f === 'img') return fRow('Type', fSel('img.type', [['png', 'PNG'], ['jpeg', 'JPEG'], ['svg', 'SVG (vector)']]))
    + fSize() + fRow('Quality', fNum('img.quality', 1, 100, 64) + ' %', 'img.type=jpeg')
    + fChk('img.transp', 'Transparent background', 'img.type!=jpeg');
  if (f === 'sheet') return fSize()
    + fRow('Scale', [1,2,4,8].map(n => '<button type="button" data-sheet-scale="' + n + '">' + n + '×</button>').join(' '))
    + fRange('sheet')
    + fRow('Columns', fNum('sheet.columns', 0, 900, 64) + ' <strong style="font:900 32px/1 system-ui;-webkit-text-stroke:1.6px currentColor;vertical-align:middle" title="1188 · Square root · Automatic layout">√</strong> 0 = Auto')
    + fChk('sheet.transp', 'Transparent background')
    + '<p class="hint">Size is per frame. Vectors render at export resolution. Sprite Pivot is embedded in PNG metadata. Frames run left to right, then top to bottom.</p>';
  if (f === 'seq') return fRow('Type', fSel('seq.type', [['png', 'PNG'], ['jpeg', 'JPEG']]))
    + fSize() + fRange('seq') + fRow('Quality', fNum('seq.quality', 1, 100, 64) + ' %', 'seq.type=jpeg')
    + fChk('seq.transp', 'Transparent background', 'seq.type!=jpeg')
    + fRow('Number digits', fNum('seq.pad', 1, 6, 56));
  if (!hasMR || !vopts.length) return '<p>This browser can’t record video. Try Chrome, Edge or Firefox.</p>';
  return fRow('Format', fSel('vid.format', vopts)) + fRow('Quality', fSel('vid.quality', [['low', 'Low (2 Mbps)'], ['medium', 'Medium (5 Mbps)'], ['high', 'High (10 Mbps)'], ['max', 'Maximum (20 Mbps)']]))
    + fSize()
    + fChk('vid.alpha', 'Ignore stage colour (alpha channel)', 'vid.format!=mp4', 'Works in Chrome and Edge with WebM')
    + fRow('Span', fSel('vid.span', [['all', 'Entire movie'], ['frames', 'Frame range'], ['time', 'Time']]))
    + fRow('Frames', fNum('vid.from', 1, 900, 64) + ' to ' + fNum('vid.to', 0, 900, 64) + ' <span class="hint" style="margin:0">(0 = last)</span>', 'vid.span=frames')
    + fRow('Time', 'start ' + '<input type="number" data-s="vid.start" min="0" step="0.1" style="width:64px"> s &nbsp;length <input type="number" data-s="vid.dur" min="0" step="0.1" style="width:64px"> s', 'vid.span=time')
    + fRow('Repeat', fNum('vid.repeat', 1, 20, 56) + ' time(s)')
    + '<p class="hint">Video is recorded in real time, so it takes as long as the clip plays. Timeline sounds are included in video exports (GIF is silent).</p>';
}
const XMIME = {
  webm: () => ['video/webm;codecs=vp9', 'video/webm'].filter((m) => MediaRecorder.isTypeSupported(m)),
  webm8: () => ['video/webm;codecs=vp8'].filter((m) => MediaRecorder.isTypeSupported(m)),
  mp4: () => ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4'].filter((m) => MediaRecorder.isTypeSupported(m))
};
function xFrames(s) {
  const n = S.doc.frames;
  if (s.span === 'time') {
    const a = clamp(Math.round((+s.start || 0) * S.doc.fps), 0, n - 1), len = +s.dur > 0 ? Math.max(1, Math.round(s.dur * S.doc.fps)) : n;
    return [a, Math.min(n - 1, a + len - 1)];
  }
  if (s.all || s.span === 'all') return [0, n - 1];
  const a = clamp((s.from | 0) || 1, 1, n), b = s.to ? clamp(s.to | 0, a, n) : n;
  return [a - 1, b - 1];
}
function xDims(s, even) {
  const d = S.doc; let w = Math.max(1, Math.round(d.w * s.scale / 100)), h = Math.max(1, Math.round(d.h * s.scale / 100));
  if (even) { w += w & 1; h += h & 1; }
  return [w, h];
}
let xSndBytes = 0;
function sheetLayout(s) {
  const [a, b] = xFrames(s), count = b - a + 1, [w, h] = xDims(s);
  const columns = clamp((s.columns | 0) || Math.round(Math.sqrt(count * h / w)), 1, count);
  const rows = Math.ceil(count / columns);
  return { w, h, columns, rows, width: columns * w, height: rows * h, count };
}
// Canvas PNG always begins with the signature and the 25-byte IHDR chunk.
// Insert ASCII JSON before image data without re-encoding any pixels.
function withSheetPivot(png, metadata) {
  const data = new TextEncoder().encode('tEXtOskyn.SpritePivot\0' + JSON.stringify(metadata));
  let crc = 0xffffffff;
  for (const byte of data) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0);
  }
  const chunk = new Uint8Array(data.length + 8), view = new DataView(chunk.buffer);
  view.setUint32(0, data.length - 4);
  chunk.set(data, 4);
  view.setUint32(data.length + 4, crc ^ 0xffffffff);
  return new Blob([png.slice(0, 33), chunk, png.slice(33)], {type:'image/png'});
}
function exportLimit(fmt, s) {
  if (fmt === 'sheet') {
    const { width, height } = sheetLayout(s);
    return width > 8192 || height > 8192 || width * height > 40e6
      ? 'Sprite sheet exceeds 8192 px per side or 40 megapixels. Reduce scale, shorten the range or adjust columns.' : '';
  }
  if (!['gif', 'img', 'seq', 'vid'].includes(fmt) || (fmt === 'img' && s.type === 'svg')) return '';
  const [w, h] = xDims(s, fmt === 'vid'), f = fmt === 'img' ? 1 : (() => { const a = xFrames(s); return a[1] - a[0] + 1; })();
  if (w > 8192 || h > 8192 || w * h > 40e6) return 'The output would be ' + w + ' × ' + h + ' px, which is more than a browser can draw in one image (limit about 8192 px a side or 40 megapixels). Lower the scale and try again.';
  if ((fmt === 'gif' || fmt === 'seq') && w * h * f > 3e9) return 'This would render ' + f + ' frames of ' + w + ' × ' + h + ' px, which is more than a browser tab can keep in memory. Lower the scale or export a shorter frame range.';
  return '';
}
function xSync(active) {
  const d = S.doc, body = $('#mBody');
  for (const el of body.querySelectorAll('[data-s]')) {
    if (el === active) continue;
    const v = xGet(el.dataset.s);
    if (el.type === 'checkbox') el.checked = !!v; else if (String(el.value) !== String(v)) el.value = v;
  }
  const s = XS[XS.fmt];
  if (s && s.scale != null) {
    const [w, h] = xDims(s);
    for (const [id, v] of [['xw', w], ['xh', h], ['xp', Math.round(s.scale * 10) / 10]]) { const el = $('#' + id); if (el && el !== active) el.value = v; }
  }
  const test = (expr) => {
    let neg = false, m;
    if ((m = /^(.+?)!=(.+)$/.exec(expr))) return String(xGet(m[1])) !== m[2];
    if ((m = /^(.+?)=(.+)$/.exec(expr))) return String(xGet(m[1])) === m[2];
    if (expr[0] === '!') { neg = true; expr = expr.slice(1); }
    return neg ? !xGet(expr) : !!xGet(expr);
  };
  for (const row of body.querySelectorAll('[data-when]')) {
    const on = test(row.dataset.when);
    row.classList.toggle('off', !on);
    row.querySelectorAll('input,select').forEach((i) => { i.disabled = !on; });
  }
  const nm = $('#xName'); if (nm && nm !== active) nm.value = XS.name;
  nm.placeholder = safeName(d.name);
  let info = '';
  const fr = (a) => a[1] - a[0] + 1;
  if (XS.fmt === 'html') {
    const sz = (xSndBytes && XS.html.sound ? xSndBytes * 1.34 : 0) + 190000 + JSON.stringify(d, noSounds).length;
    info = 'About ' + (sz > 1e6 ? (sz / 1048576).toFixed(1) + ' MB' : Math.round(sz / 1024) + ' KB') + ' · ' + d.w + ' × ' + d.h + ' px, ' + d.frames + ' frames at ' + d.fps + ' fps' + (XS.html.pack === 'zip' ? ' · index.html, main.js, animation.js, libs/' : '');
    const nt = $('#xSndNote'); if (nt) nt.textContent = xSndBytes ? 'This animation has sounds (about ' + (xSndBytes / 1048576).toFixed(1) + ' MB); they are embedded in the file.' : '';
  } else if (XS.fmt === 'gif') { const [w, h] = xDims(s), f = fr(xFrames(s)); info = w + ' × ' + h + ' px · ' + f + ' frames · ' + (f / (100 / Math.max(2, Math.round(100 / (s.fps || d.fps)))) ).toFixed(1) + ' s'; }
  else if (XS.fmt === 'img') { const [w, h] = xDims(s); info = s.type === 'svg' ? 'Frame ' + fnum(S.frame) + ' as vector, ' + d.w + ' × ' + d.h + ' units' : w + ' × ' + h + ' px · frame ' + fnum(S.frame); }
  else if (XS.fmt === 'sheet') {
    $$('#xFields [data-sheet-scale]').forEach(b => b.setAttribute('aria-pressed', String(s.scale === Number(b.dataset.sheetScale) * 100)));
    const g = sheetLayout(s);
    info = g.width + ' × ' + g.height + ' px · ' + g.columns + ' × ' + g.rows + ' grid · ' + g.count + ' frames · ~' + (g.width * g.height * 4 / 1048576).toFixed(2) + ' MiB decoded (RGBA)';
  }
  else if (XS.fmt === 'seq') { const [w, h] = xDims(s); info = w + ' × ' + h + ' px · ' + fr(xFrames(s)) + ' images in a .zip'; }
  else { const [w, h] = xDims(s, true), f = fr(xFrames(s)); info = w + ' × ' + h + ' px · ' + f + ' frames · ' + (f * s.repeat / d.fps).toFixed(1) + ' s'; }
  { const le = exportLimit(XS.fmt, s || {}); if (le) info += ' · ⚠ too large, lower the scale or range'; }
  $('#xInfo').textContent = info;
}
function openExport(fmt) {
  exitAllSyms();
  if (!XS) XS = loadXS();
  if (fmt) XS.fmt = fmt;
  if (typeof S.doc.stageTransparent === "boolean") {
    for (const key of ['img','seq','sheet']) XS[key].transp = S.doc.stageTransparent;
  }
  xSndBytes = Object.values(S.doc.sounds || {}).reduce((a, s) => a + (s.size || 0), 0);
  $('#modal').classList.add('wide');
  const body = openModal('Export', '<div class="xd"><div class="xlist" role="tablist" aria-label="Export format">' + XFMT.map((f) => '<button role="tab" data-xf="' + f.id + '"><b>' + f.n + '</b><em>' + f.d + '</em></button>').join('') + '</div><div class="xopts"><div class="xr"><span>File name</span><div class="xc"><input type="text" id="xName" spellcheck="false" aria-label="File name"></div></div><div id="xFields"></div><p class="hint" id="xInfo" style="margin-top:10px"></p></div></div>',
    [{ label: 'Cancel' }, { label: 'Export', primary: true, keep: true, fn: startExport }]);
  body.addEventListener('click', e => {
    const b = e.target.closest('[data-sheet-scale]');
    if (!b) return;
    XS.sheet.scale = Number(b.dataset.sheetScale) * 100;
    saveXS();
    xSync();
  });
  let cameraChecked=true;
  const showFmt = () => {
    $$('[data-xf]', body).forEach((b) => { const on = b.dataset.xf === XS.fmt; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
    $('#xFields').innerHTML = xBodyHTML(XS.fmt);
    if(S.doc.camera && XS.fmt!=='sheet'){
      $('#xFields').insertAdjacentHTML('afterbegin',fRow('<label for="xCamera">Use camera</label>', '<input type="checkbox" id="xCamera">'));
      $('#xCamera').checked=cameraChecked;
      $('#xCamera').onchange=e=>{cameraChecked=e.target.checked;};
    }
    $$('#mFoot button').forEach((b) => { if (b.textContent === 'Export') b.disabled = XS.fmt === 'vid' && typeof MediaRecorder === 'undefined'; });
    xSync(null); saveXS();
  };
  body.addEventListener('click', (e) => { const b = e.target.closest('[data-xf]'); if (b) { XS.fmt = b.dataset.xf; showFmt(); } });
  body.addEventListener('keydown', (e) => {
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && e.target.closest('[data-xf]')) {
      e.preventDefault(); const ids = XFMT.map((f) => f.id), i = ids.indexOf(XS.fmt); XS.fmt = ids[(i + (e.key === 'ArrowDown' ? 1 : -1) + ids.length) % ids.length]; showFmt(); $('[data-xf="' + XS.fmt + '"]', body).focus();
    }
  });
  const onEdit = (e) => {
    const el = e.target;
    if (el.id === 'xName') { XS.name = el.value.slice(0, 60); saveXS(); return; }
    const sz = el.dataset && el.dataset.size, s = XS[XS.fmt];
    if (sz) {
      const v = parseFloat(el.value);
      if (v > 0) { s.scale = clamp(sz === 'w' ? v / S.doc.w * 100 : sz === 'h' ? v / S.doc.h * 100 : v, 1, 1600); saveXS(); xSync(el); }
      return;
    }
    if (!el.dataset || !el.dataset.s) return;
    let v = el.type === 'checkbox' ? el.checked : el.type === 'number' ? (el.value === '' ? 0 : parseFloat(el.value)) : el.value;
    if (el.dataset.s === 'gif.colors') v = parseInt(v, 10);
    xSet(el.dataset.s, v); saveXS(); xSync(el);
  };
  body.addEventListener('input', onEdit); body.addEventListener('change', onEdit);
  showFmt();
}
function exportDialog(kind) { openExport({ zip: 'seq', gif: 'gif', video: 'vid', vid: 'vid', html: 'html', img: 'img', seq: 'seq' }[kind] || undefined); }
function exportStill(kind) { if (!XS) XS = loadXS(); XS.img.type = kind === 'svg' ? 'svg' : 'png'; openExport('img'); }
function exportHTML() { openExport('html'); }

/* Each video export owns its audio graph; monitor settings do not affect the file. */
async function videoAudioMix(fps) {
  const records=recordAudioRecords(), sources=[], cache=new Map();
  let context=null, destination=null;
  const dispose=async()=>{
    for(const source of sources){try{source.stop();}catch(_){}try{source.disconnect();}catch(_){}}
    if(destination){destination.stream.getTracks().forEach(t=>t.stop());destination.disconnect();}
    if(context&&context.state!=='closed')await context.close().catch(()=>{});
    cache.clear();
  };
  try {
    if(records.length) {
      const AC=window.AudioContext||window.webkitAudioContext;
      if(!AC)throw Error('Audio export is unavailable in this browser.');
      context=new AC();await context.resume();
      if(context.state!=='running')throw Error('Audio export could not start. Try again.');
      for(const name of new Set(records.map(r=>r.name))) {
        const raw=atob(S.doc.sounds[name].b64),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
        try{cache.set(name,{buffer:await context.decodeAudioData(bytes.buffer)});}
        catch(_){throw Error('Could not decode sound: '+name);}
      }
      destination=context.createMediaStreamDestination();
    }
    const cues=recordAudioCues(fps,records,cache);
    return {context,stream:destination?.stream,dispose,
      start(a,b,reps,epoch){
        const begin=a/fps,end=(b+1)/fps,length=end-begin;
        for(let r=0;r<reps;r++)for(const cue of cues) {
          const from=Math.max(begin,cue.start),to=Math.min(end,cue.end);
          if(to<=from)continue;
          const source=context.createBufferSource();sources.push(source);
          source.buffer=cue.buffer;source.loop=cue.loop;source.connect(destination);
          source.start(epoch+r*length+from-begin,(from-cue.start)%cue.buffer.duration,to-from);
        }
      }
    };
  }catch(error){await dispose();throw error;}
}

async function startExport() {
  const useCamera=$('#xCamera')?.checked!==false;
  const fmt = XS.fmt, s = XS[fmt] || {}, d = useCamera?S.doc:{...S.doc,camera:undefined}, name = xBase();
  const renderMovie=(fmt==="gif"||fmt==="vid")?C.movieRenderer(d.lib):null;
  saveXS();
  $('#modal').classList.remove('wide');
  let cancelled = false;
  openModal('Exporting…', '<div class="bar"><i id="xBar"></i></div><div class="hint" id="xMsg">Starting…</div>', [{ label: 'Cancel' }]);
  modalCancel = () => { cancelled = true; };
  const prog = (i, n, msg) => { $('#xBar').style.width = Math.round(i / n * 100) + '%'; $('#xMsg').textContent = msg || ('Frame ' + i + ' of ' + n); };
  const wasPlaying = S.playing; if (wasPlaying) stopPlay();
  try { await C.preloadImages(); } catch (e) { /* draw what loaded */ }
  const limitErr = exportLimit(fmt, s);
  if (limitErr) { modalCancel = null; openModal('Export is too large', '<p>' + limitErr + '</p>'); return; }
  const finish = async (fname, blob) => { modalCancel = null; closeModal(); await saveFile(fname, blob); };
  try {
    if (fmt === 'html') {
      prog(0, 1, 'Building…'); await tickMs();
      const r = buildPlayer({ doc:d, sound: s.sound, loop: s.loop, center: s.center, resp: s.resp, fill: s.fill, controls: s.controls, bg: s.bg, hidden: s.hidden, pack: s.pack });
      if (s.pack === 'zip') {
        if (typeof JSZip === 'undefined') throw new Error('The ZIP library did not load.');
        const z = new JSZip();
        z.file('index.html', r.html); z.file('main.js', r.boot); z.file('animation.js', r.anim);
        z.file('libs/onionskyn-core.js', r.core); z.file('libs/onionskyn-runtime.js', r.rtm);
        return await finish(name + '-html.zip', await z.generateAsync({ type: 'blob', compression: 'DEFLATE' }));
      }
      return await finish(name + '.html', new Blob([r.html], { type: 'text/html' }));
    }
    if (fmt === 'img') {
      if (s.type === 'svg') { const sd = s.transp ? Object.assign({}, d, { bg: 'transparent' }) : d; return await finish(name + '-' + String(S.frame + 1).padStart(3, '0') + '.svg', new Blob([outputSVG(sd, S.frame)], { type: 'image/svg+xml' })); }
      const jpeg = s.type === 'jpeg', c = renderFrameCanvas(S.frame, s.scale / 100, { useCamera, transparent: s.transp && !jpeg });
      const b = await toBlob(c, jpeg ? 'image/jpeg' : 'image/png', s.quality / 100);
      if (!b) throw new Error('Could not encode the image.');
      return await finish(name + '-' + String(S.frame + 1).padStart(3, '0') + (jpeg ? '.jpg' : '.png'), b);
    }
    const [a, b] = xFrames(s), n = b - a + 1;
    if (fmt === 'sheet') {
      const g = sheetLayout(s), sheet = document.createElement('canvas');
      const {x, y} = spritePivot.point();
      const metadata = {
        version: 1, origin: 'top-left', units: 'px',
        pivot: {x: x * g.w / d.w, y: y * g.h / d.h},
        document: {width: d.w, height: d.h, pivot: {x, y}},
        frame: {width: g.w, height: g.h}, columns: g.columns, rows: g.rows, count: g.count
      };
      sheet.width = g.width; sheet.height = g.height;
      const ctx = sheet.getContext('2d');
      for (let i = 0; i < n; i++) {
        if (cancelled) return;
        const frame = renderFrameCanvas(a + i, s.scale / 100, { sheet:true, transparent: s.transp });
        ctx.drawImage(frame, i % g.columns * g.w, Math.floor(i / g.columns) * g.h, g.w, g.h);
        prog(i + 1, n); await tickMs();
      }
      if (cancelled) return;
      const blob = await toBlob(sheet, 'image/png');
      if (!cancelled) return await finish(name + '-sheet.png', withSheetPivot(blob, metadata));
      return;
    }
    if (fmt === 'seq') {
      if (typeof JSZip === 'undefined') throw new Error('The ZIP library did not load.');
      const zip = new JSZip(), jpeg = s.type === 'jpeg';
      for (let f = a; f <= b; f++) {
        if (cancelled) return;
        const blob = await toBlob(renderFrameCanvas(f, s.scale / 100, { useCamera, transparent: s.transp && !jpeg }), jpeg ? 'image/jpeg' : 'image/png', s.quality / 100);
        zip.file(name + '_' + String(f + 1).padStart(clamp(s.pad | 0, 1, 6), '0') + (jpeg ? '.jpg' : '.png'), blob);
        prog(f - a + 1, n); await tickMs();
      }
      prog(n, n, 'Packing ZIP…');
      return await finish(name + '-frames.zip', await zip.generateAsync({ type: 'blob', compression: 'STORE' }));
    }
    if (fmt === 'gif') {
      const [w, h] = xDims(s), fps = s.fps > 0 ? s.fps : d.fps, delay = Math.max(2, Math.round(100 / fps));
      const m = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(s.matte || '#ffffff') || [0, 'ff', 'ff', 'ff'];
      const global = s.palette === 'global';
      const gw = C.gifWriter(w, h, { global, loop: s.loop === 'forever' ? 0 : s.loop === 'once' ? -1 : (s.loopN > 1 ? s.loopN - 1 : -1), colors: s.colors, dither: s.dither, ditherAmt: s.ditherAmt / 100, transparent: s.transp, matte: [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)] });
      const passes=global?2:1;
      for(let pass=0;pass<passes;pass++){
        const collecting=global && pass===0;
        for(let f=a;f<=b;f++){
          if(cancelled)return;
          const c=renderMovie(()=>renderFrameCanvas(f,s.scale/100,{useCamera,transparent:s.transp}));
          const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
          if(collecting)gw.observeFrame(data);
          else gw.addFrame(data,delay);
          prog(pass*n+f-a+1,passes*n,(collecting?'Building palette · ':'Encoding frame ')+(f-a+1)+' of '+n);
          await tickMs();
        }
      }
      const blob = new Blob([gw.finish()], { type: 'image/gif' });
      return await finish(name + '.gif', blob);
    }
    /* video */
    if (typeof MediaRecorder === 'undefined' || !HTMLCanvasElement.prototype.captureStream) throw new Error('This browser can’t record video.');
    const mimes = XMIME[s.format] ? XMIME[s.format]() : [];
    if (!mimes.length) throw new Error('This browser can’t record that video format. Pick another one.');
    const [w, h] = xDims(s, true), c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d', { alpha: !!s.alpha });
    const draw = (f) => { x.setTransform(1, 0, 0, 1, 0, 0); if (s.alpha && s.format !== 'mp4') x.clearRect(0, 0, w, h); else { x.fillStyle = d.bg; x.fillRect(0, 0, w, h); } x.setTransform(w / d.w, 0, 0, h / d.h, 0, 0); x.transform(...C.cameraMatrix(d,f)); renderMovie(()=>drawFrameObjs(x, f)); };
    draw(a);
    const bps = { low: 2e6, medium: 5e6, high: 10e6, max: 20e6 }[s.quality] || 1e7;
    const mix=await videoAudioMix(d.fps);
    let stream=null,rec=null,done=null,output=null;
    try {
      if(cancelled)return;
      let mime=mimes[0];
      if(mix.stream) {
        const candidates=s.format==='mp4'
          ? ['video/mp4;codecs=avc1.42E01E,mp4a.40.2','video/mp4']
          : s.format==='webm8'?['video/webm;codecs=vp8,opus','video/webm']
          : ['video/webm;codecs=vp9,opus','video/webm;codecs=vp8,opus','video/webm'];
        mime=candidates.find(m=>MediaRecorder.isTypeSupported(m));
        if(!mime)throw Error('This browser cannot export audio in that format. Try WebM.');
      }
      stream=c.captureStream(d.fps);
      if(mix.stream)mix.stream.getAudioTracks().forEach(track=>stream.addTrack(track));
      rec=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:bps,audioBitsPerSecond:192000});
      const chunks=[];
      rec.ondataavailable=ev=>{if(ev.data&&ev.data.size)chunks.push(ev.data);};
      let recorderError=null;
      done=new Promise(resolve=>{rec.onstop=resolve;rec.onerror=ev=>{recorderError=ev.error||Error('Video recording failed.');resolve();};});
      rec.start();
      const reps=clamp(s.repeat|0||1,1,20),total=n*reps;
      const epoch=mix.context?mix.context.currentTime:0,t0=performance.now();
      mix.start(a,b,reps,epoch);
      const elapsed=()=>mix.context?(mix.context.currentTime-epoch)*1000:performance.now()-t0;
      while(elapsed()<total*1000/d.fps) {
        if(cancelled)return;
        if(recorderError)throw recorderError;
        const i=Math.min(total-1,Math.floor(elapsed()*d.fps/1000));
        draw(a+(i%n));prog(i+1,total,'Recording frame '+(i+1)+' of '+total);
        await tickMs(Math.max(1,(i+1)*1000/d.fps-elapsed()));
      }
      rec.stop();await done;
      if(recorderError)throw recorderError;
      const mp4=/mp4/.test(mime);
      output={name:name+(mp4?'.mp4':'.webm'),blob:new Blob(chunks,{type:mp4?'video/mp4':'video/webm'})};
    } finally {
      if(rec&&rec.state!=='inactive'){rec.stop();if(done)await done;}
      if(stream)stream.getTracks().forEach(track=>track.stop());
      await mix.dispose();
    }
    if(output)await finish(output.name,output.blob);
    return;
  } catch (err) {
    modalCancel = null; closeModal();
    openModal('Export failed', '<p>' + String(err && err.message || err).replace(/</g, '&lt;') + '</p>');
  } finally {
    if (wasPlaying) startPlay();
  }
}

/* ---------- help ---------- */
function showHelp() {
  const rows = [[', / . with Shift, Ctrl or Alt','Jump 10 frames, jump between keys, or go to the start/end'], ['Page Up / Down','Layer above / below'], ['On ?','Enter keeps the key, T adds motion, Shift+T adds shape, Ctrl+Enter repeats the prior transition, Backspace discards the pose'], ['V / A', 'Selection / node edit'], ['P / Y / B / F', 'Pen / pencil / brush / fluid brush'], ['[ and ]', 'Brush size smaller / larger'], ['L R O', 'Line, rectangle, ellipse'], ['Ellipse handles', 'Drag to open a mouth; double-click the ellipse to finish as a path'], ['Soft body (slime HUD)', 'In Edit: slime → diamond → click one vector figure. Switch to Animate to bend. +/− adjusts the selected bone; ↑/↓ orders its body part on the current keyframe; same figure detaches. Colored dots toggle editor-only influence zones. Branched bodies: use a closed, filled figure; bind with limbs apart.'], ['Bone HUD: Ctrl / Shift', 'Hold menu on its joint / hide controls'], ['T', 'Text (Esc or click away to finish)'], ['K / I / H', 'Bucket, eyedropper, hand'],
    ['F8', 'Convert selection to symbol (Fn+F8 on some laptops)'], ['F9', 'Script editor'],
    ['F5 / F6 / F7', 'Insert frame / keyframe / blank keyframe'], ['⇧F5 / ⇧F6', 'Remove selected frames / clear keyframe'], [', and .', 'Previous / next frame'],
    ['Q (Record armed)', 'Hold while dragging objects, nodes, curves or ellipse mouth handles to record keyframes'], ['Enter', 'Play or stop (finishes a pen path)'], ['Ctrl+Shift+G', 'Ungroup existing groups'], ['Ctrl+C X V D', 'Copy, cut, paste, duplicate'], ['Ctrl+Alt+V', 'Paste in the original position'],
    ['Ctrl+drag (V / A)', 'Select fully enclosed objects; Ctrl starts the box over artwork; Shift adds'], ['Ctrl+Z / ⇧Z', 'Undo / redo'], ['Ctrl+S', 'Save project'], ['Ctrl + Alt + Shift + Arrows','Move the pivot by 1 px without moving the selection.'], ['Alt + Arrows','Rotate objects or selected nodes by 22.5° (Shift = 45°, Ctrl = 11.25°). Right / Up clockwise, Left / Down counterclockwise.'], ['Arrows', 'Move selected objects or nodes by 1 px (Shift = 10 px, Ctrl = 0.1 px)'], ['Space-drag', 'Pan the stage'], ['Ctrl+wheel / Shift+wheel', 'Zoom / horizontal pan'], ['Shift / Ctrl or Alt', 'Constrain / from centre while drawing']];
  rows.unshift(['Ctrl+K / ⌘K / ?', 'Search Help']);
  const phone=document.body.classList.contains('oskyn-mobile');
  const topics=[
    ['Footprints & tracks','Draw a line or an open path. Enable Stroke, then choose Pattern and a footprint. Size changes the print, Spacing sets the distance between steps, Stride separates left and right, and Turn angles the toes. Offset shifts the trail. Reverse swaps direction. Animate Progress from 0 to 100 with Tween or Shape to reveal each step.',null,'footprints tracks pattern dashes trail pēdiņas'],
    ['Temporary keyframe (?)','Editing held artwork creates a ? at the playhead. Click ? or + Key to keep it. Tween or Shape connects the previous key to it. Click another cell in the same row to apply edits to the previous key. Undo restores ?. Other rows and keyboard navigation leave it pending. Editing the same held pose later keeps the earlier ? as a plain key. Enter keeps a key, Backspace discards it. T adds motion, Shift+T adds shape. Ctrl+Enter repeats the previous transition (T or S hint), otherwise it keeps a plain key.',null,'temporary keyframe pagaidu kadrs'],
    ['Smart Stroke · Σ','Use Selection (V) to select two or more filled shapes on unlocked layers. Choose Σ in '+(phone?'More (⋯)':'the top bar')+'. In Object → Σ Outline, leave Keep individual strokes off for a single shared outline. Select a member and press Σ again to remove it.','#bSmart','kontūra viena līnija apmale kopīga līnija outline border'],
    ['Motion tween','Place the object on the first keyframe. Insert a later key with + Key, move the object there, then select the first key and choose Tween. Set Easing in Frame.','[data-fr="motion"]','kustība pārvietošana bumba'],
    ['Shape tween','Create two keyframes with compatible vector shapes. Edit the second shape, return to the first key and choose Shape.','[data-fr="shape"]','forma morph'],
    ['Keyframes','Use + Key to copy the current pose into a new keyframe. + Blank starts empty. Editing inside a tween adds a key there.','[data-fr="key"]','kadrs kadri atslēgkadrs'],
    ['Onion skin','Show neighbouring frames as faint references. '+(phone?'Hold':'Right-click')+' a timeline cell for frame options.','#pOnion','spoks ghost sīpols'],
    ['Attachment Point','Select the object that should follow. Choose Attachment Point and pick the target node. Keep offset preserves the distance from the pivot to the node.','#attachPoint','piesaiste piesaistīt cepure'],
    ['Star templates','Hold Star / Cog before drawing. For an existing star, '+(phone?'open Edit → Templates.':'click ▦ beside the point count.')+' Use My templates to save and share your shapes.','[data-tool="star"]','zvaigzne sagataves āboliņš clover mutate'],
    ['Arrow attachments','Select an arrow and open Edit. Attach tail and Attach tip connect to object pivots or nodes.','[data-tool="arrow"]','bulta'],
    ['Export','Choose a format, frame range and size. Use camera exports the camera view. Use HTML5 for interactive scripts.','#mExport','gif video png svg eksportēt'],
    ['Edit across frames · ∞','Select an object, open Object and choose Edit across frames to change its appearance on several keys.','#across','opacity blur stroke krāsa caurspīdīgums'],
    ...TOOLS.filter(t=>t.id).map(t=>[t.n.split(' (')[0]+(t.k?' · '+t.k:''),t.n,'[data-tool="'+t.id+'"]',({bone:'kauli skelets soft body',gradient:'gradients krāsa',select:'iezīmēt atlasīt',node:'mezgli',ellipse:'aplis bumba',camera:'kamera'})[t.id]||''])
  ];
  const lessons=[['01 · Bouncing Ball',[
    'Start a 640 × 360 project at 24 fps. Draw a floor at Y = 320 on a separate layer.',
    'On Layer 1 draw a 40 px circle. Keep its X position constant. Set the centre Y at each key below. Use + Key before moving the ball.',
    'Frame 1 → 80   ·   13 → 300   ·   21 → 200   ·   29 → 300   ·   34 → 260   ·   39 → 300.',
    'Select the first key of each interval and choose Tween. In Frame → Easing, use Ease in for falls (1, 21, 34) and Ease out for rises (13, 29).',
    'Preview through frame 48. The ball should slow at each peak and touch the floor without sinking. Hold the final pose. Open the downloaded example with File → Open.'
  ].join('\n\n'),null,'tutorial pamācība bumba lēciens kustība motion tween easing','01-bouncing-ball.json'],
  ['02 · The Swinging Lantern',[
    'Intermediate · Bones and Edit across frames',
    'Open the downloaded project with File → Open. Compare frames 1 and 25. On the chain layer, choose Bones (J) to see how the links bend as the lantern swings.',
    'Select the light layer and scrub slowly. Watch how the animated symbols follow the bone in position and angle while their own five-frame loops keep playing.',
    'Try a new glass colour. At frame 1, select the glass on the lantern layer, enable ∞ Edit across frames and change Fill. Check frames 25, 49 and 73 to see the new tint throughout the swing.',
    'To change the flicker, open a symbol on the light layer. Select a shape inside it and use ∞ Edit across frames to recolour it. Return to the main scene and preview the swing. Turn ∞ off before editing a single keyframe.'
  ].join('\n\n'),null,'tutorial pamācība laterna ķēde kauli bone attachments motion tween','02-swinging-lantern.json'],
  ['03 · Pawprints in the Snow',[
    'Intermediate · Animated tracks and Shape tweens · Made on mobile',
    'Open the downloaded project with File → Open. Play the scene once. Can you tell where the cat went without ever seeing it?',
    'On Layer 2, scrub from frame 13 to 72. Select the trail and compare Progress at both ends of the Shape tween. A second path takes the pawprints around the stump to the tree from frame 73 to 90.',
    'Switch to Falling snow. Scrub from frame 84 to 90 to see the snow drop from the branch just as the last pawprints appear.',
    'Try making the last few prints linger. On Layer 2 at frame 120, select the short trail near the tree and raise Opacity to 60%. Play frames 91 to 127 and watch the two trails fade at different speeds.'
  ].join('\n\n'),null,'tutorial pamācība pēdiņas kaķis sniegs cat footprints disappearing tracks progress opacity fade shape tween mobile','03-pawprints-in-the-snow.json']];
  const sections=[['Features',topics],['Shortcuts',rows],['Tutorials',lessons]];
  const body=openModal('Help',`<style>
    #helpFind{width:100%;height:40px;font-size:16px;padding:6px 10px}
    #helpTabs{display:flex;gap:4px;margin:9px 0}
    #helpTabs button{flex:1;padding:5px 2px;min-height:36px}
    #helpTabs button[aria-pressed=true]{background:var(--accent);color:var(--accentFg,white)}
    #helpList{height:48dvh;overflow:auto;overscroll-behavior:contain;touch-action:pan-y}
    #helpList article{border-top:1px solid var(--line);padding:10px 4px;display:flow-root}
    #helpList p{white-space:pre-line;margin:4px 0;line-height:1.5}
    #helpList button{float:right;margin:0 0 5px 8px;min-height:36px}
    #helpList h4{margin:8px 0;color:var(--accent)}
    </style><input id="helpFind" type="search" autocomplete="off" placeholder="Search features, shortcuts, tutorials" aria-label="Search Help">
    <div id="helpTabs"></div><div id="helpList"></div><p class="hint">Oskyn ${APP_VERSION} · File → Report a problem</p>`);
  const input=body.querySelector('#helpFind'),tabs=body.querySelector('#helpTabs'),list=body.querySelector('#helpList');
  let tab=0;
  const normalize=s=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'');
  function render(){
    list.replaceChildren();list.scrollTop=0;
    const query=normalize(input.value.trim()),terms=query.split(/\s+/);
    sections.forEach(([name,items],i)=>{
      tabs.children[i].setAttribute('aria-pressed',String(!query&&tab===i));
      if(!query&&tab!==i)return;
      const matches=items.filter(([title,text,,tags])=>{
        const words=normalize([name,title,text,tags].join(' '));
        return terms.every(t=>words.includes(t));
      });
      if(!matches.length)return;
      if(query){const h=document.createElement('h4');h.textContent=name;list.append(h);}
      for(const [title,text,selector,,project] of matches){
        const row=document.createElement('article'),label=document.createElement('strong'),p=document.createElement('p');
        if(selector){
          const b=document.createElement('button');b.textContent='Show me';b.className='btn';
          b.onclick=()=>{closeModal();helpReveal(selector);};row.append(b);
        }
        label.textContent=title;p.textContent=text;row.append(label);
        if(project){
          const link=document.createElement('a');
          link.href='https://gap4456.github.io/oskyn/tutorials/'+project;
          link.download=project;link.target='_blank';link.rel='noopener';
          link.className='btn primary';link.style.cssText='display:flex;justify-content:center;align-items:center;min-height:44px;margin:8px 0';
          link.textContent='Download project (.json)';row.append(link);
        }
        row.append(p);list.append(row);
      }
    });
    if(!list.children.length)list.textContent='No matches. Try a tool name or shortcut.';
  }
  sections.forEach(([name],i)=>{
    const b=document.createElement('button');b.className='btn';b.textContent=name;
    b.onclick=()=>{input.value='';tab=i;render();};tabs.append(b);
  });
  input.oninput=render;render();
  if(!phone)input.focus();
}
let helpPanel=()=>{};
function helpReveal(selector){
  let target=$(selector);
  if(!target)return;
  if(target.closest('#kSelectBar')&&S.tool!=='select'){
    target=$('[data-tool="select"]');toast('Choose Selection first, then select your artwork.');
  }
  if(selector==='#across')setTab('obj');
  helpPanel(target);
  requestAnimationFrame(()=>{
    target.scrollIntoView({block:'nearest',inline:'center'});
    const old=target.style.outline;
    target.style.outline='3px solid #ef6342';
    setTimeout(()=>{target.style.outline=old;},3200);
  });
}

/* ---------- sounds ---------- */
function persistSounds(){recordAudioPrune();}
async function restoreSounds(){refreshSoundSelect();warnMissingMedia();}
function missingMedia() {
  const n = (o) => Object.values(o || {}).filter((m) => m && !m.b64).length;
  return { images: n(S.doc.images), sounds: n(S.doc.sounds) };
}
let mediaWarnedAt = 0;
function warnMissingMedia(prefix, force) {
  const m = missingMedia();
  if (!m.images && !m.sounds) return false;
  if (!force && Date.now() - mediaWarnedAt < 4000) return true;
  mediaWarnedAt = Date.now();
  const parts = []; if (m.images) parts.push(m.images + (m.images === 1 ? ' image' : ' images')); if (m.sounds) parts.push(m.sounds + (m.sounds === 1 ? ' sound' : ' sounds'));
  toast((prefix || '') + parts.join(' and ') + ' are missing embedded data in this project. Open a complete saved project or re-import them from the Library tab.');
  return true;
}
function persistImages() { /* Media stays embedded in the current project. */ }
async function restoreImages(){C.setImages(S.doc.images);await C.preloadImages();invalidate();renderLibrary(true);warnMissingMedia();}

function loadImgEl(url) { return new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('decode')); i.src = url; }); }
async function addImageFile(file) {
  try {
    const url = await new Promise((res, rej) => { const r = new FileReader(); r.onerror = () => rej(r.error); r.onload = () => res(String(r.result)); r.readAsDataURL(file); });
    const el = await loadImgEl(url);
    let w = el.naturalWidth || el.width, h = el.naturalHeight || el.height, mime = file.type || 'image/png', dataUrl = url;
    if (!w || !h) { w = 300; h = 300; }
    const big = url.length * 0.75 > 1500000 || Math.max(w, h) > 2400;
    if (big && mime !== 'image/svg+xml') {
      const k = Math.min(1, 2048 / Math.max(w, h)), cv = document.createElement('canvas');
      cv.width = Math.max(1, Math.round(w * k)); cv.height = Math.max(1, Math.round(h * k));
      cv.getContext('2d').drawImage(el, 0, 0, cv.width, cv.height);
      mime = /png|gif|webp/.test(mime) ? 'image/png' : 'image/jpeg';
      dataUrl = cv.toDataURL(mime, 0.9); w = cv.width; h = cv.height;
    }
    const b64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
    const im = S.doc.images || (S.doc.images = {});
    let name = file.name || 'image.png', i = 2;
    while (im[name]) name = (file.name || 'image.png').replace(/(\.[^.]*)?$/, ' ' + i++ + '$1');
    im[name] = { name, mime, b64, w, h, size: Math.round(b64.length * 0.75) };
    C.setImages(im); persistImages(); await C.preloadImages();
    return name;
  } catch (e) { toast('Could not read ' + (file.name || 'that image') + ' as a picture.'); return false; }
}
function placeImage(name) {
  const im = (S.doc.images || {})[name]; if (!im) return false;
  const k = Math.min(1, S.doc.w * 0.8 / im.w, S.doc.h * 0.8 / im.h);
  const o = { id: uid(), kind: 'image', img: name, w: im.w, h: im.h, op: 1, t: { x: S.doc.w / 2 - im.w * k / 2, y: S.doc.h / 2 - im.h * k / 2, sx: k, sy: k, r: 0 } };
  if (!addObject(o)) { toast('Select an unlocked, visible layer to place the image on.'); return false; }
  renderLibrary(true); return true;
}
async function importImages(files) {
  let n = 0, last = '';
  for (const f of files) { const nm = await addImageFile(f); if (nm) { placeImage(nm); n++; last = nm; } }
  if (n) toast(n > 1 ? 'Placed ' + n + ' images' : 'Placed ' + last);
}
const isImageFile = (f) => /^image\//.test(f.type) || /\.(png|jpe?g|gif|webp|svg)$/i.test(f.name || '');
let sndSig = '';
function refreshSoundSelect() {
  const names = Object.keys(S.doc.sounds || {}), sig = names.join('\u0001');
  if (sig === sndSig) return;
  sndSig = sig;
  const sel = $('#kfSound'), cur = sel.value;
  sel.textContent = '';
  const o0 = document.createElement('option'); o0.value = ''; o0.textContent = names.length ? 'None' : 'None (no sounds yet)'; sel.appendChild(o0);
  for (const n of names) { const o = document.createElement('option'); o.value = n; o.textContent = n.split('/').pop(); sel.appendChild(o); }
  sel.value = cur;
}
let audition = null, auditionUrl = null;
function stopAudition() {
  const a = audition, url = auditionUrl;
  audition = null; auditionUrl = null;
  if (a) { a.pause(); a.removeAttribute('src'); a.load(); }
  if (url) URL.revokeObjectURL(url);
  $$('[data-sp]').forEach((b) => { b.textContent = '▶'; });
  $('#sndPlay').textContent = '▶';
}
function auditionSound(name, btn) {
  const wasPlaying = audition && audition._name === name;
  stopAudition();
  const s = (S.doc.sounds || {})[name];
  if (wasPlaying) return;
  if (!s || !s.b64) { toast('That sound’s audio data is not loaded.'); return; }
  const bin = atob(s.b64), u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  const a = new Audio();
  auditionUrl = URL.createObjectURL(new Blob([u8], { type: s.mime || 'audio/mpeg' }));
  a._name = name; audition = a;
  const failed = () => {
    if (audition !== a) return;
    stopAudition();
    toast('Could not play that sound here.');
  };
  a.addEventListener('ended', () => { if (audition === a) stopAudition(); });
  a.addEventListener('error', failed);
  a.src = auditionUrl;
  try {
    a.play().then(() => { if (audition === a && btn) btn.textContent = '■'; }).catch(failed);
  } catch (e) { failed(); }
}
function addSoundFile(file) {
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onerror = () => { toast('Could not read ' + file.name); resolve(false); };
    r.onload = () => {
      const url = String(r.result), b64 = url.slice(url.indexOf(',') + 1);
      const ext = (file.name.split('.').pop() || '').toLowerCase();
      const mime = file.type || (ext === 'wav' ? 'audio/wav' : ext === 'ogg' ? 'audio/ogg' : ext === 'm4a' ? 'audio/mp4' : 'audio/mpeg');
      const sn = S.doc.sounds || (S.doc.sounds = {});
      let name = file.name, i = 2;
      while (sn[name]) name = file.name.replace(/(\.[^.]*)?$/, ' ' + i++ + '$1');
      sn[name] = { name, mime, b64, size: Math.round(b64.length * 0.75), ids: [] };
      persistSounds(); refreshSoundSelect(); resolve(name);
    };
    r.readAsDataURL(file);
  });
}
function showSounds() {
  const sn = S.doc.sounds || {}, names = Object.keys(sn);
  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;');
  const rows = names.map((n, i) => '<div class="row" style="grid-template-columns:30px minmax(0,1fr) 62px 30px;align-items:center"><button class="mini1" data-sp="' + i + '" aria-label="Play ' + esc(n) + '">▶</button><span title="' + esc(n) + (sn[n].ids && sn[n].ids.length ? ' — id: ' + esc(sn[n].ids.join(', ')) : '') + '" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + esc(n.split('/').pop()) + '</span><em style="color:var(--mut);font-style:normal">' + Math.max(1, Math.round((sn[n].size || 0) / 1024)) + ' KB</em><button class="mini1" data-sd="' + i + '" aria-label="Remove ' + esc(n) + '">✕</button></div>').join('');
  const body = openModal('Sound library', (names.length ? '<div style="max-height:46vh;overflow:auto">' + rows + '</div><p class="hint">Pick a sound for a keyframe in the <b>Frame</b> tab. Scripts can play them by name with <code>createjs.Sound.play("id")</code>. Sounds play in Preview, HTML export, and while holding Q with Record Audio enabled.</p>' : '<p>No sounds yet. Add an MP3, WAV or OGG file, or import a .fla that contains sounds.</p>'),
    [{ label: 'Add sound…', keep: true, fn: () => $('#sndIn').click() }, { label: 'Close', primary: true, fn: stopAudition }]);
  body.addEventListener('click', (e) => {
    const pl = e.target.closest('[data-sp]'), dl = e.target.closest('[data-sd]');
    if (pl) auditionSound(names[+pl.dataset.sp], pl);
    else if (dl) { stopAudition(); delete S.doc.sounds[names[+dl.dataset.sd]]; persistSounds(); refreshSoundSelect(); showSounds(); }
  });
}

/* ---------- in-page script editor ---------- */
const CED = { lid: null, f: 0, fs: 13, tm: 0, kind:'frame', id:null, doc:null, scope:null };
try { const v = parseFloat(sessionPrefs.getItem('flashcraft.cedfs')); if (v >= 9 && v <= 26) CED.fs = v; } catch (e) { /* default */ }
const CED_KW = new Set('break case catch class const continue debugger default delete do else export extends finally for function if import in instanceof let new return super switch throw try typeof var void while with yield async await of'.split(' '));
const CED_BI = new Set('this createjs exportRoot stage window document console true false null undefined lib images Math JSON Date Array Object parseInt parseFloat setTimeout setInterval'.split(' '));
function cedHighlight(code) {
  const re = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?|`(?:\\[\s\S]|[^`\\])*`?)|(0x[0-9a-f]+|\b\d[\d_]*\.?\d*(?:e[+-]?\d+)?)|([A-Za-z_$][\w$]*)/gi;
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  let out = '', last = 0, m;
  while ((m = re.exec(code))) {
    out += esc(code.slice(last, m.index));
    const t = esc(m[0]);
    if (m[1] != null) out += '<span class="tk-com">' + t + '</span>';
    else if (m[2] != null) out += '<span class="tk-str">' + t + '</span>';
    else if (m[3] != null) out += '<span class="tk-num">' + t + '</span>';
    else if (CED_KW.has(m[4])) out += '<span class="tk-kw">' + t + '</span>';
    else if (CED_BI.has(m[4])) out += '<span class="tk-bi">' + t + '</span>';
    else if (code[re.lastIndex] === '(') out += '<span class="tk-fn">' + t + '</span>';
    else out += t;
    last = re.lastIndex;
  }
  return out + esc(code.slice(last));
}
function cedTarget(){
  if(S.doc!==CED.doc||JSON.stringify(S.edit.map(e=>e.sym))!==CED.scope)return null;
  const layer=getLayer(CED.lid);if(!layer)return null;
  const value=CED.kind==='instance'?C.evalLayerObjs(layer,CED.f).find(o=>o.id===CED.id):C.kfAt(layer,CED.f);
  return value?{layer,value}:null;
}
function cedRender() {
  const ta = $('#cedTa'), v = ta.value;
  $('#cedHi').innerHTML = cedHighlight(v) + '\n ';
  const n = v.split('\n').length;
  let g = '';
  for (let i = 1; i <= n; i++) g += i + '\n';
  $('#cedGut').textContent = g;
  cedScroll(); cedStatus();
}
function cedScroll() {
  const ta = $('#cedTa');
  $('#cedHi').scrollTop = ta.scrollTop; $('#cedHi').scrollLeft = ta.scrollLeft; $('#cedGut').scrollTop = ta.scrollTop;
}
function cedStatus() {
  const ta = $('#cedTa'), v = ta.value, pos = ta.selectionStart, before = v.slice(0, pos).split('\n');
  let msg = '<span class="good">✓ no syntax errors</span>';
  if (v.trim()) { try { if(S.doc.lang==='as1')new Function('__scope','with (__scope) {\n'+C.as1Prepare(v)+'\n}');else new Function(v); } catch (e) { if (e instanceof SyntaxError) msg = '<span class="bad">' + String(e.message).replace(/&/g, '&amp;').replace(/</g, '&lt;') + '</span>'; else msg = ''; } } else msg = '';
  $('#cedStat').innerHTML = '<span>Ln ' + before.length + ', Col ' + (before[before.length - 1].length + 1) + '</span><span>' + v.split('\n').length + ' lines</span>' + msg;
}
function cedApplyFont() { $('#ced .cbody').style.fontSize = CED.fs + 'px'; try { sessionPrefs.setItem('flashcraft.cedfs', String(CED.fs)); } catch (e) { /* ignore */ } }
function openCed(kind='frame') {
  const one=singleSel(),instance=kind==='instance';
  const l=instance&&one?getLayer(one.lid):curLayer(),value=instance?one?.o:l&&C.kfAt(l,S.frame);
  if(!l||l.locked||!value||(instance&&(value.kind!=='clip'||!(value.mc||value.btn)))){toast(instance?'Select a Movie clip or Button on an unlocked layer first.':'Select an unlocked keyframe first (F6 adds one).');return;}
  CED.lid=l.id;CED.f=S.frame;CED.kind=instance?'instance':'frame';CED.id=instance?one.id:null;CED.doc=S.doc;CED.scope=JSON.stringify(S.edit.map(e=>e.sym));
  const where=S.edit.length?S.edit.map(e=>e.sym.split('/').pop()).join(' › '):'Scene 1';
  $('#cedTitle').textContent=instance?'Instance script — '+where+' › '+(value.name||value.sym)+' · frame '+(S.frame+1):'Frame script — '+where+' › '+l.name+' · frame '+(S.frame+1);
  $('#ced').classList.add('on');
  const ta=$('#cedTa');ta.readOnly=false;ta.value=value.script||'';
  cedApplyFont();cedRender();ta.focus();ta.setSelectionRange(0,0);ta.scrollTop=0;ta.scrollLeft=0;cedScroll();cedStatus();
}
function closeCed(){ $('#ced').classList.remove('on'); }
function cedCommit(){
  const target=cedTarget();
  if(!target){toast('The script target changed. Reopen its script to continue editing.');closeCed();return;}
  if(target.layer.locked){$('#cedTa').value=target.value.script||'';cedRender();toast('Unlock the layer before editing its script.');return;}
  const v=$('#cedTa').value;if(v===(target.value.script||''))return;
  beginEditOnce();
  const value=CED.kind==='instance'?C.ensureEditable(target.layer,CED.f).objs.find(o=>o.id===CED.id):target.value;
  if(!value)return;
  if(v.trim())value.script=v;else delete value.script;
  markDirty();invalidate();drawTimeline();refreshProps();
}

function cedInsert(ta, text) {
  ta.focus();
  if (!document.execCommand || !document.execCommand('insertText', false, text)) ta.setRangeText(text, ta.selectionStart, ta.selectionEnd, 'end');
}
function cedKey(e) {
  const ta = $('#cedTa'), mod = e.ctrlKey || e.metaKey;
  e.stopPropagation();
  if (e.key === 'Escape') { e.preventDefault(); closeCed(); return; }
  if (mod && e.key === 'Enter') { e.preventDefault(); openPreview(); return; }
  if (e.key === 'Tab') {
    e.preventDefault();
    const v = ta.value, s = ta.selectionStart, en = ta.selectionEnd;
    if (s === en && !e.shiftKey) { cedInsert(ta, '  '); return; }
    const ls = v.lastIndexOf('\n', s - 1) + 1;
    const blockEnd = en;
    const seg = v.slice(ls, blockEnd), lines = seg.split('\n');
    const out = lines.map((ln) => (e.shiftKey ? ln.replace(/^ {1,2}|^\t/, '') : '  ' + ln)).join('\n');
    ta.setSelectionRange(ls, blockEnd);
    cedInsert(ta, out);
    ta.setSelectionRange(ls, ls + out.length);
    return;
  }
  if (e.key === 'Enter' && !mod && !e.shiftKey) {
    e.preventDefault();
    const v = ta.value, s = ta.selectionStart, ls = v.lastIndexOf('\n', s - 1) + 1;
    const line = v.slice(ls, s), ind = /^\s*/.exec(line)[0];
    const opens = /[{(\[]\s*$/.test(line), nextCloses = /^[\])}]/.test(v.slice(ta.selectionEnd));
    if (opens && nextCloses) { cedInsert(ta, '\n' + ind + '  \n' + ind); const pos = s + 1 + ind.length + 2; ta.setSelectionRange(pos, pos); }
    else cedInsert(ta, '\n' + ind + (opens ? '  ' : ''));
    return;
  }
  if (mod && e.key === '/') {
    e.preventDefault();
    const v = ta.value, s = ta.selectionStart, en = ta.selectionEnd, ls = v.lastIndexOf('\n', s - 1) + 1;
    const lines = v.slice(ls, en).split('\n'), all = lines.every((ln) => !ln.trim() || /^\s*\/\//.test(ln));
    const out = lines.map((ln) => (all ? ln.replace(/^(\s*)\/\/ ?/, '$1') : ln.replace(/^(\s*)/, '$1// '))).join('\n');
    ta.setSelectionRange(ls, en); cedInsert(ta, out); ta.setSelectionRange(ls, ls + out.length);
    return;
  }
}
function bindCed() {
  const ta = $('#cedTa');
  ta.addEventListener('input', () => { cedRender(); cedCommit(); });
  ta.addEventListener('scroll', cedScroll);
  ta.addEventListener('keydown', cedKey);
  ['keyup', 'click', 'select'].forEach((ev) => ta.addEventListener(ev, cedStatus));
  $('#cedClose').addEventListener('click', closeCed);
  $('#cedPrev').addEventListener('click', openPreview);
  $('#cedBig').addEventListener('click', () => { CED.fs = Math.min(26, CED.fs + 1); cedApplyFont(); cedScroll(); });
  $('#cedSmall').addEventListener('click', () => { CED.fs = Math.max(9, CED.fs - 1); cedApplyFont(); cedScroll(); });
  const box=$('#ced');
  $('#cedWide').addEventListener('click',()=>{const wide=box.classList.toggle('wide-editor');$('#cedWide').setAttribute('aria-pressed',String(wide));cedScroll();});
  new ResizeObserver(()=>cedScroll()).observe(box);
  $('#kfPop').addEventListener('click',()=>openCed('frame'));
  $('#kfScript').addEventListener('dblclick',()=>openCed('frame'));
  $('#iscriptPop').addEventListener('click',()=>openCed('instance'));
  $('#iscript').addEventListener('dblclick',()=>openCed('instance'));
  // sounds
  $('#sndLib').addEventListener('click', showSounds);
  $('#sndPlay').addEventListener('click', (e) => { const n = $('#kfSound').value; if (n) auditionSound(n, e.currentTarget); else toast('Choose a sound first.'); });
  const kfHere2 = () => { const l = curLayer(); return l && C.kfAt(l, S.frame); };
  const setSnd = () => {
    const k = kfHere2(); if (!k) return;
    beginEditOnce();
    const name = $('#kfSound').value;
    if (name) k.sound = { name, sync: $('#kfSync').value, loop: clamp(parseInt($('#kfLoop').value, 10) || 0, 0, 99) }; else delete k.sound;
    clearTimeout(saveTimer); saveTimer = 0; drawTimeline();
  };
  ['kfSound', 'kfSync'].forEach((id) => $('#' + id).addEventListener('change', setSnd));
  $('#kfLoop').addEventListener('input', setSnd);
  $('#sndIn').addEventListener('change', async (e) => {
    const files = Array.from(e.target.files || []); e.target.value = '';
    let last = null;
    for (const f of files) last = (await addSoundFile(f)) || last;
    renderLibrary(true);
    if (last) { toast('Added ' + (files.length > 1 ? files.length + ' sounds' : last)); if (modalBg.classList.contains('on') && $('#mTitle').textContent === 'Sound library') showSounds(); }
  });
}


/* ---------- properties tabs ---------- */
const TABS = ['obj', 'text', 'brush', 'align', 'frame', 'lib', 'doc'];
const LS_TAB = 'flashcraft.tab', LS_PIN = 'flashcraft.tabpin';
function setTab(id) {
  if (!TABS.includes(id) || (id === 'brush' && S.tool !== 'fluid')) id = 'obj';
  S.tab = id;
  spritePivot.tabChanged(id);
  $$('#ptabs [role=tab]').forEach((b) => { const on = b.dataset.tab === id; b.setAttribute('aria-selected', String(on)); b.tabIndex = on ? 0 : -1; });
  $$('#props .pane').forEach((p) => p.classList.toggle('on', p.dataset.pane === id));
  try { sessionPrefs.setItem(LS_TAB, id); } catch (e) { /* ignore */ }
  if (id === 'lib') renderLibrary(true);
}
function autoTab(id) { if (!S.tabPin) setTab(id); }
function setPin(v) {
  S.tabPin = !!v;
  const b = $('#ptabPin'); b.setAttribute('aria-pressed', String(S.tabPin));
  b.title = S.tabPin ? 'Tab locked — click to let tabs follow your selection' : 'Tabs follow your selection — click to lock this tab';
  try { sessionPrefs.setItem(LS_PIN, S.tabPin ? '1' : ''); } catch (e) { /* ignore */ }
}
function bindTabs() {
  const tabs = $$('#ptabs [role=tab]');
  tabs.forEach((b) => {
    b.addEventListener('click', () => setTab(b.dataset.tab));
    b.addEventListener('keydown', (e) => {
      const d = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (e.key === 'Home' || e.key === 'End') { e.preventDefault(); const vis = tabs.filter((x) => !x.hidden), t = vis[e.key === 'Home' ? 0 : vis.length - 1]; setTab(t.dataset.tab); t.focus(); return; }
      if (!d) return;
      e.preventDefault(); const vis = tabs.filter((x) => !x.hidden), j = vis.indexOf(b), t = vis[(j + d + vis.length) % vis.length]; setTab(t.dataset.tab); t.focus();
    });
  });
  $('#ptabPin').addEventListener('click', () => setPin(!S.tabPin));
  let t0 = 'obj', pin = false;
  try { t0 = sessionPrefs.getItem(LS_TAB) || 'obj'; pin = !!sessionPrefs.getItem(LS_PIN); } catch (e) { /* ignore */ }
  setPin(pin); setTab(t0);
  $('#sndLib').addEventListener('click', () => setTab('lib'));
}
let selKey = '';
function trackSelTab(sels) {
  const k = S.sel.map((s) => s.id).join(',');
  if (k === selKey) return;
  selKey = k;
  if (!sels.length || S.tool === 'fluid') return;
  autoTab(sels.some((s) => s.o.kind === 'text') && sels.length === 1 ? 'text' : 'obj');
}

/* ---------- fluid brush panel ---------- */
const LS_FBP = 'flashcraft.fbpresets';
const FB_ROWS = [['size', 'Size', 1, 200], ['stab', 'Stabilizer', 0, 100], ['smooth', 'Curve smoothing', 0, 100], ['round', 'Roundness', 5, 100], ['angle', 'Angle', 0, 180], ['taper', 'Taper', 0, 100], ['vel', 'Velocity', -100, 100], ['press', 'Pressure', 0, 100], ['alpha', 'Fill opacity', 0, 100]];
const FB_KEYS = FB_ROWS.map((r) => r[0]).concat(['zoom', 'color']);
let fbPresets = [], fbActive = -1;
function fbLoad() { try { const a = JSON.parse(sessionPrefs.getItem(LS_FBP) || '[]'); fbPresets = Array.isArray(a) ? a.filter((x) => x && typeof x.name === 'string').slice(0, 40) : []; } catch (e) { fbPresets = []; } }
function fbStore() { try { sessionPrefs.setItem(LS_FBP, JSON.stringify(fbPresets)); } catch (e) { toast('Couldn’t save presets in this browser.'); } }
function fbCur() { const o = {}; for (const k of FB_KEYS) o[k] = S.style.fb[k]; return o; }
function fbSame(a, b) { return FB_KEYS.every((k) => a[k] === b[k]); }
function fbSet(key, v) {
  const r = FB_ROWS.find((x) => x[0] === key), fb = S.style.fb;
  if (r) { v = Number(v); if (!isFinite(v)) return; fb[key] = clamp(Math.round(v), r[2], r[3]); }
  else if (key === 'zoom') fb.zoom = !!v; else if (key === 'color') rememberDrawingColour(String(v));
  fbSync(); invalidate();
}
function fbSync() {
  const box = $('#fbBox'); if (!box || !box.firstChild) return;
  const fb = S.style.fb;
  for (const r of FB_ROWS) { setVal($('#fb_' + r[0]), fb[r[0]]); setVal($('#fb_' + r[0] + 'N'), fb[r[0]]); }
  $('#fb_zoom').checked = !!fb.zoom; $('#fb_merge').checked = fb.merge !== false; setVal($('#fb_color'), fb.color);
  const act = fbPresets[fbActive];
  $('#fbUpdate').disabled = !(act && !fbSame(act, fbCur()));
  $$('#fbList .fbitem button[data-fa]').forEach((b) => b.setAttribute('aria-pressed', String(!!act && +b.dataset.fa === fbActive && fbSame(act, fbCur()))));
}
function fbRender() {
  const l = $('#fbList'); l.textContent = '';
  if (!fbPresets.length) { const p = document.createElement('div'); p.className = 'hint'; p.style.margin = '0'; p.textContent = 'No presets yet.'; l.appendChild(p); return; }
  fbPresets.forEach((pr, i) => {
    const d = document.createElement('div'); d.className = 'fbitem';
    const a = document.createElement('button'); a.dataset.fa = i; a.textContent = pr.name; a.title = 'Use this preset';
    const x = document.createElement('button'); x.dataset.fd = i; x.textContent = '✕'; x.title = 'Delete this preset'; x.setAttribute('aria-label', 'Delete preset ' + pr.name);
    d.appendChild(a); d.appendChild(x); l.appendChild(d);
  });
}
function bindFluid() {
  fbLoad();
  const box = $('#fbBox');
  let h = '<div class="fbr"><label>Fill colour</label><input type="color" id="fb_color" aria-label="Fluid brush colour" style="width:100%"></div>';
  for (const r of FB_ROWS) h += '<div class="fbr"><label for="fb_' + r[0] + '">' + r[1] + '</label><input type="range" id="fb_' + r[0] + '" min="' + r[2] + '" max="' + r[3] + '" step="1"><input type="number" id="fb_' + r[0] + 'N" min="' + r[2] + '" max="' + r[3] + '" step="1" aria-label="' + r[1] + ' value"></div>';
  h += '<label class="fbchk"><input type="checkbox" id="fb_zoom"> Zoom size with stage</label>';
  h += '<label class="fbchk" title="Strokes of the same colour drawn one after another join into a single shape. Turn off to keep every stroke separate."><input type="checkbox" id="fb_merge"> Merge strokes into one shape</label>';
  h += '<div class="hint" style="margin:0 0 4px">Velocity: positive = faster strokes get thinner, negative = thicker. Pressure needs a pen; velocity needs real mouse or pen movement.</div>';
  box.innerHTML = h;
  for (const r of FB_ROWS) {
    $('#fb_' + r[0]).addEventListener('input', (e) => fbSet(r[0], e.target.value));
    $('#fb_' + r[0] + 'N').addEventListener('input', (e) => { if (e.target.value !== '') fbSet(r[0], e.target.value); });
  }
  $('#fb_zoom').addEventListener('change', (e) => fbSet('zoom', e.target.checked));
  $('#fb_merge').addEventListener('change', (e) => { S.style.fb.merge = e.target.checked; });
  $('#fb_color').addEventListener('input', (e) => fbSet('color', e.target.value));
  $('#fbSave').addEventListener('click', () => {
    const nm = ($('#fbName').value || '').trim().slice(0, 40) || ('Preset ' + (fbPresets.length + 1));
    const i = fbPresets.findIndex((p) => p.name === nm), pr = Object.assign({ name: nm }, fbCur());
    if (i >= 0) fbPresets[i] = pr; else { fbPresets.push(pr); if (fbPresets.length > 40) fbPresets.shift(); }
    fbActive = fbPresets.findIndex((p) => p.name === nm); $('#fbName').value = ''; fbStore(); fbRender(); fbSync(); toast('Saved preset “' + nm + '”.');
  });
  $('#fbUpdate').addEventListener('click', () => { const a = fbPresets[fbActive]; if (!a) return; Object.assign(a, fbCur()); fbStore(); fbSync(); toast('Updated “' + a.name + '”.'); });
  $('#fbReset').addEventListener('click', () => { Object.assign(S.style.fb, FB_DEFAULT, {color:S.style.drawColor||S.style.fb.color}); fbActive = -1; fbSync(); invalidate(); });
  $('#fbList').addEventListener('click', (e) => {
    const a = e.target.closest('[data-fa]'), d = e.target.closest('[data-fd]');
    if (a) { const pr = fbPresets[+a.dataset.fa]; if (!pr) return; for (const k of FB_KEYS) if (pr[k] !== undefined) S.style.fb[k] = pr[k]; rememberDrawingColour(S.style.fb.color);fbActive = +a.dataset.fa; fbSync(); invalidate(); }
    else if (d) { const i = +d.dataset.fd; fbPresets.splice(i, 1); if (fbActive === i) fbActive = -1; else if (fbActive > i) fbActive--; fbStore(); fbRender(); fbSync(); }
  });
  window.__fbSet = fbSet;
  window.__fbPresets = () => fbPresets;
  fbRender(); fbSync();
}

/* ---------- align / distribute ---------- */
function alignTargets() {
  const sels = selEval().filter((s) => { const l = getLayer(s.lid); return l && !l.locked; });
  for (const lid of new Set(sels.map((s) => s.lid))) C.ensureEditable(getLayer(lid), S.frame);
  const out = [];
  for (const s of sels) { const o = findEditable(s.lid, s.id); const b = o && worldBounds(o); if (b) out.push({ o, b }); }
  return out;
}
function centreByPivot(){
  const selected=selEval().filter(s=>!getLayer(s.lid)?.locked);
  if(selected.length<2)return toast('Select at least two unlocked objects.');
  // Resolve the back pivot before editing, even if it is on a tween.
  const ordered=layers().flatMap(l=>C.evalLayerObjs(l,S.frame)
    .map(o=>selected.find(s=>s.lid===l.id&&s.id===o.id)).filter(Boolean));
  if(ordered.length<2)return;
  const [back,...rest]=ordered;
  const anchor=o=>mapply(matOf(o.t),...getPivot(o));
  const [x,y]=anchor(back.o);
  pushUndo();
  for(const lid of new Set(rest.map(s=>s.lid)))C.ensureEditable(getLayer(lid),S.frame);
  for(const s of rest){
    const o=findEditable(s.lid,s.id);
    if(!o)continue;
    const [px,py]=anchor(o);
    o.t.x+=x-px;o.t.y+=y-py;
  }
  commit();
}
function alignSel(mode) {
  if(mode==='backpivot')return centreByPivot();
  const n = selEval().length;
  if (!n) { toast('Select something to align.'); return; }
  pushUndo();
  const items = alignTargets();
  if (!items.length) { H.stack.pop(); return; }
  if(mode==='backcenter'){
    // Layers and object arrays are stored back to front.
    const ordered=layers().flatMap(l=>C.evalLayerObjs(l,S.frame)).filter(o=>items.some(i=>i.o.id===o.id));
    const back=items.find(i=>i.o.id===ordered[0]?.id);
    if(items.length<2||!back){H.stack.pop();updateHistoryButtons();toast('Select at least two unlocked objects.');return;}
    for(const {o,b} of items)if(o!==back.o){o.t.x+=(back.b.x0+back.b.x1-b.x0-b.x1)/2;o.t.y+=(back.b.y0+back.b.y1-b.y0-b.y1)/2;}
    commit();return;
  }
  const toStage = $('#alignStage').checked || items.length === 1;
  const ref = toStage ? { x0: 0, y0: 0, x1: S.doc.w, y1: S.doc.h } : {
    x0: Math.min(...items.map((i) => i.b.x0)), y0: Math.min(...items.map((i) => i.b.y0)),
    x1: Math.max(...items.map((i) => i.b.x1)), y1: Math.max(...items.map((i) => i.b.y1))
  };
  for (const { o, b } of items) {
    if (mode === 'left') o.t.x += ref.x0 - b.x0;
    else if (mode === 'right') o.t.x += ref.x1 - b.x1;
    else if (mode === 'hcenter') o.t.x += (ref.x0 + ref.x1) / 2 - (b.x0 + b.x1) / 2;
    else if (mode === 'top') o.t.y += ref.y0 - b.y0;
    else if (mode === 'bottom') o.t.y += ref.y1 - b.y1;
    else if (mode === 'vcenter') o.t.y += (ref.y0 + ref.y1) / 2 - (b.y0 + b.y1) / 2;
  }
  commit();
}
function distribute(axis) {
  if (selEval().length < 3) { toast('Select three or more objects to distribute.'); return; }
  pushUndo();
  const items = alignTargets();
  if (items.length < 3) { H.stack.pop(); return; }
  const h = axis === 'h', c = (i) => (h ? (i.b.x0 + i.b.x1) : (i.b.y0 + i.b.y1)) / 2;
  items.sort((a, b) => c(a) - c(b));
  const first = c(items[0]), step = (c(items[items.length - 1]) - first) / (items.length - 1);
  items.forEach((it, i) => { const d = first + step * i - c(it); if (h) it.o.t.x += d; else it.o.t.y += d; });
  commit();
}
function bindAlign() {
  $$('[data-al]').forEach((b) => b.addEventListener('click', () => alignSel(b.dataset.al)));
  $$('[data-dist]').forEach((b) => b.addEventListener('click', () => distribute(b.dataset.dist)));
}
function refreshAlignUI(n) {
  $$('[data-al]').forEach((b) => { b.disabled = ['backcenter','backpivot'].includes(b.dataset.al)?n<2:!n; });
  $$('[data-dist]').forEach((b) => { b.disabled = n < 3; });
  $('#alignInfo').textContent = n ? n + (n === 1 ? ' object' : ' objects') : 'select objects';
}

/* ---------- library tab ---------- */
let libSig = '';
const escH = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
function renderLibrary(force) {
  if (!S.doc) return;
  const q = ($('#libFilter').value || '').trim().toLowerCase();
  const lib = S.doc.lib || {}, sn = S.doc.sounds || {}, imgs = S.doc.images || {};
  const syms = Object.keys(lib), snds = Object.keys(sn), inames = Object.keys(imgs);
  const sig = [q, S.edit.length, inames.join('|'), syms.map((k) => k + ':' + (lib[k].frames || 1)).join('|'), snds.join('|')].join('\u0002');
  if (!force && sig === libSig) return;
  libSig = sig;
  const hit = (n) => !q || n.toLowerCase().includes(q);
  const sv = syms.filter(hit), nv = snds.filter(hit), iv = inames.filter(hit);
  $('#libImgInfo').textContent = inames.length ? String(inames.length) : '';
  $('#libImgs').innerHTML = iv.length ? iv.map((n) => '<div class="libitem"><img class="thumb" alt="" src="data:' + escH(imgs[n].mime) + ';base64,' + (imgs[n].b64 || '') + '"><span class="nm" title="' + escH(n) + '">' + escH(n) + '<em>' + imgs[n].w + '×' + imgs[n].h + '</em></span><span class="acts"><button data-ip="' + escH(n) + '">Place</button><button data-id="' + escH(n) + '" aria-label="Remove ' + escH(n) + '">✕</button></span></div>').join('')
    : '<div class="libempty">' + (inames.length ? 'No images match.' : 'No images yet. Add a PNG, JPG, GIF or WebP, or drop one on the window.') + '</div>';
  $('#libSymInfo').textContent = syms.length ? String(syms.length) : '';
  $('#libSndInfo').textContent = snds.length ? String(snds.length) : '';
  $('#libSyms').innerHTML = sv.length ? sv.map((n) => '<div class="libitem"><span class="nm" title="' + escH(n) + '">' + escH(n.split('/').pop()) + '<em>' + Math.max(1, lib[n].frames || 1) + ' fr</em></span><span class="acts"><button data-lp="' + escH(n) + '" aria-label="Place ' + escH(n) + ' on stage">Place</button><button data-le="' + escH(n) + '" aria-label="Edit ' + escH(n) + '">Edit</button><button data-ld="' + escH(n) + '" aria-label="Delete ' + escH(n) + '">✕</button></span></div>').join('')
    : '<div class="libempty">' + (syms.length ? 'No symbols match.' : 'No symbols yet. Select objects and choose Convert to symbol, or import a .fla.') + '</div>';
  $('#libSnds').innerHTML = nv.length ? nv.map((n) => '<div class="libitem"><span class="nm" title="' + escH(n) + '">' + escH(n.split('/').pop()) + '<em>' + Math.max(1, Math.round((sn[n].size || 0) / 1024)) + ' KB</em></span><span class="acts"><button data-sp="' + escH(n) + '" aria-label="Play ' + escH(n) + '">▶</button><button data-sd="' + escH(n) + '" aria-label="Remove ' + escH(n) + '">✕</button></span></div>').join('')
    : '<div class="libempty">' + (snds.length ? 'No sounds match.' : 'No sounds yet. Add an MP3, WAV or OGG.') + '</div>';
}
function placeSymbol(sym) {
  if (!S.doc.lib[sym]) return;
  const o = { id: uid(), kind: 'clip', sym, mc: true, mode: 'loop', first: 0, pv: [0, 0], op: 1, t: { x: S.doc.w / 2, y: S.doc.h / 2, sx: 1, sy: 1, r: 0 } };
  if (S.edit.some((e) => e.sym === sym)) { toast('A symbol can’t contain itself.'); return; }
  if (addObject(o)) toast('Placed ' + sym.split('/').pop());
  else toast('This layer is locked or hidden.');
}
let bitmapConverting=false;
async function convertToBitmap() {
  if(bitmapConverting)return;
  const selection=selEval(),doc=S.doc,frame=S.frame,path=JSON.stringify(S.edit.map(e=>e.sym));
  if(!selection.length){toast('Select artwork to convert to bitmap.');return;}
  const layer=getLayer(selection[0].lid);
  if(selection.some(s=>s.lid!==layer?.id)){toast('Convert to bitmap works within a single layer.');return;}
  if(!layer||layer.locked||layer.visible===false){toast('Unlock and show the selected layer first.');return;}
  if(selection.some(s=>s.o.skel)){toast('Select artwork, not skeleton control guides.');return;}
  const ids=new Set(selection.map(s=>s.id)),selectionKey=JSON.stringify(S.sel);
  bitmapConverting=true;
  try {
    await C.preloadImages();if(document.fonts?.ready)await document.fonts.ready;
    if(S.doc!==doc||S.frame!==frame||JSON.stringify(S.edit.map(e=>e.sym))!==path||JSON.stringify(S.sel)!==selectionKey||getLayer(layer.id)!==layer)return;
    const evaluated=C.evalLayerObjs(layer,frame).filter(o=>ids.has(o.id));
    const padding=(o,scale=1)=>{
      scale*=Math.max(1,Math.abs(o.t?.sx||1),Math.abs(o.t?.sy||1));
      const own=(Math.max(0,+o.blur||0)*4+(o.stroke?Math.max(0,+o.sw||0)*5:0)+(o.kind==='text'?Math.max(16,...(o.runs||[]).map(r=>r.size||16)):0))*scale;
      return own+Math.max(0,...C.kidsOf(o).map(ch=>padding(ch,scale)));
    };
    let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    for(const o of evaluated){const b=worldBounds(o);if(!b)continue;const pad=padding(o)+4;x0=Math.min(x0,b.x0-pad);y0=Math.min(y0,b.y0-pad);x1=Math.max(x1,b.x1+pad);y1=Math.max(y1,b.y1+pad);}
    x0=Math.floor(x0);y0=Math.floor(y0);x1=Math.ceil(x1);y1=Math.ceil(y1);
    const w=x1-x0,h=y1-y0;
    if(!Number.isFinite(w)||!Number.isFinite(h)||w<=0||h<=0){toast('The selection has no visible size.');return;}
    if(w>16384||h>16384||w*h>24000000){toast('The selection is too large to convert at full resolution.');return;}
    const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext('2d',{willReadFrequently:true});ctx.translate(-x0,-y0);
    for(const o of evaluated)drawObj(ctx,o,{});
    const pixels=ctx.getImageData(0,0,w,h).data;
    let left=w,top=h,right=-1,bottom=-1;
    for(let y=0;y<h;y++)for(let x=0;x<w;x++)if(pixels[(y*w+x)*4+3]){left=Math.min(left,x);top=Math.min(top,y);right=Math.max(right,x);bottom=Math.max(bottom,y);}
    if(right<left){toast('The selection contains no visible pixels.');return;}
    const image=document.createElement('canvas');image.width=right-left+1;image.height=bottom-top+1;
    image.getContext('2d').drawImage(canvas,left,top,image.width,image.height,0,0,image.width,image.height);
    const b64=image.toDataURL('image/png').split(',')[1],images=doc.images||(doc.images={});
    let number=1;while(images['Bitmap '+number+'.png'])number++;
    const name='Bitmap '+number+'.png';
    pushUndo();const key=C.ensureEditable(layer,frame),objects=key.objs.filter(o=>ids.has(o.id));
    const index=Math.max(...objects.map(o=>key.objs.indexOf(o)))-objects.length+1;
    images[name]={name,mime:'image/png',b64,w:image.width,h:image.height,size:Math.ceil(b64.length*3/4)};
    const result={id:uid(),kind:'image',img:name,w:image.width,h:image.height,op:1,t:{x:x0+left,y:y0+top,sx:1,sy:1,r:0}};
    key.objs=key.objs.filter(o=>!ids.has(o.id));key.objs.splice(Math.max(0,index),0,result);
    S.sel=[{lid:layer.id,id:result.id}];S.nodeSel=null;S.kNodeSelection=[];
    C.setImages(images);persistImages();await C.preloadImages();
    commit();refreshAll();renderLibrary(true);toast('Converted to bitmap. Undo restores the original artwork.');
  }catch(error){toast('Could not convert to bitmap: '+(error.message||error));}
  finally{bitmapConverting=false;}
}
function convertToSymbol() {
  try { convertToSymbolRaw(); } catch (err) { toast('Could not convert: ' + (err && err.message || err)); FCLOG.errs.push('convert: ' + (err && err.stack || err)); }
}
function convertToSymbolRaw() {
  if(selEval().some(s=>s.o.mirror)){protest('Bake the mirror with its checkmark before converting it to a symbol.');return;}
  if(selEval().some(s=>s.o.skel||s.o.sbind||s.o.skin)){toast('Convert the artwork before attaching it to a skeleton. Detach it first to convert.');return;}
  if (!S.doc.lib) S.doc.lib = {};
  const sels = selEval();
  if (!sels.length) { toast('Select objects to convert first.'); return; }
  const lids = selLayerIds();
  if (lids.length > 1) { toast('Convert works within a single layer.'); return; }
  const l = getLayer(lids[0]);
  if (l.locked) { toast('That layer is locked.'); return; }
  pushUndo();
  const kf = C.ensureEditable(l, S.frame);
  const objs = kf.objs.filter((o) => S.sel.some((s) => s.id === o.id));
  if (!objs.length) { H.stack.pop(); toast('Couldn’t find the selected objects on this frame. Click the shape again and retry.'); return; }
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const o of objs) { const b = worldBounds(o); if (b) { x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1); } }
  if (!isFinite(x0)) { H.stack.pop(); toast('That selection has no size to convert.'); return; }
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  let i = 1; while (S.doc.lib['Symbol ' + i]) i++;
  const name = 'Symbol ' + i;
  for (const o of objs) { o.t.x -= cx; o.t.y -= cy; }
  S.doc.lib[name] = { frames: 1, layers: [{ id: uid(), name: 'Layer 1', visible: true, locked: false, kfs: [{ f: 0, objs: objs.slice(), tween: 'none' }] }] };
  C.setLib(S.doc.lib);
  const clip = { id: uid(), kind: 'clip', sym: name, mc: true, mode: 'loop', first: 0, pv: [0, 0], op: 1, t: { x: cx, y: cy, sx: 1, sy: 1, r: 0 } };
  const top = Math.max(...objs.map((o) => kf.objs.indexOf(o)));
  kf.objs = kf.objs.filter((o) => !objs.includes(o));
  kf.objs.splice(Math.min(top - objs.length + 1, kf.objs.length), 0, clip);
  S.sel = [{ lid: l.id, id: clip.id }];
  if(S.tool==='arrow'&&objs.some(o=>o.arrow))setTool('select');
  commit(); buildLayerList(); renderLibrary(true);
  toast('Created ' + name + '. Double-click it to edit.');
}
function bindLib() {
  $('#libFilter').addEventListener('input', () => renderLibrary());
  $('#libConvert').addEventListener('click', convertToSymbol);
  $('#objConvert').addEventListener('click', () => { convertToSymbol(); setTab('lib'); });
  $('#objBitmap').addEventListener('click',convertToBitmap);
  $('#libAddSnd').addEventListener('click', () => $('#sndIn').click());
  $('#libAddImg').addEventListener('click', () => $('#imgIn').click());
  $('#imgIn').addEventListener('change', async (e) => { const fs = Array.from(e.target.files || []); e.target.value = ''; await importImages(fs); });
  $('#libImgs').addEventListener('click', (e) => {
    const p = e.target.closest('[data-ip]'), d = e.target.closest('[data-id]');
    if (p) placeImage(p.dataset.ip);
    else if (d) {
      const n = d.dataset.id, used = JSON.stringify([S.doc.layers, S.doc.lib]).includes('"img":' + JSON.stringify(n));
      if (used) { toast('That image is used on the stage or in a symbol. Delete those first.'); return; }
      delete S.doc.images[n]; C.setImages(S.doc.images); persistImages(); renderLibrary(true); markDirty(); autosave();
    }
  });
  const inClipboardField = t => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
  const objectClipboardType = 'application/x-onionskyn-objects';
  // Both formats carry real data, including media, for another oskyn window.
  for (const event of ['copy','cut']) window.addEventListener(event, e => {
    if (inClipboardField(e.target) || modalBg.classList.contains('on') || !e.clipboardData) return;
    copySel();
    if (!S.clipboard.length) return;
    e.preventDefault();
    const portable=JSON.stringify(objectTransfer);
    e.clipboardData.setData(objectClipboardType,portable);
    e.clipboardData.setData('text/plain',portable);
    if (event === 'cut') deleteSel();
  });
  window.addEventListener('paste', async (e) => {
    if (inClipboardField(e.target) || modalBg.classList.contains('on')) return;
    const data = e.clipboardData;
    if (!data) return;
    const portable=parseObjectTransfer(data.getData(objectClipboardType))||parseObjectTransfer(data.getData('text/plain'));
    if(portable){
      e.preventDefault();objectTransfer=portable;S.clipboard=clone(portable.objects);clipboardSpace=portable.space;pasteN=0;pasteClip();return;
    }
    if (data.getData(objectClipboardType) === '1' && S.clipboard.length) {
      e.preventDefault(); pasteClip(); return;
    }
    // Windows Snipping Tool exposes the screenshot as a clipboard image item.
    const items = Array.from(data.items || []).filter(item => item.kind === 'file' && /^image\//.test(item.type));
    const itemFiles = items.map(item => item.getAsFile()).filter(Boolean);
    const files = itemFiles.length ? itemFiles : Array.from(data.files || []).filter(isImageFile);
    if (files.length) {
      e.preventDefault();
      await importImages(files);
    } else if (S.clipboard.length) {
      e.preventDefault(); pasteClip();
    }
  });
  $('#libSyms').addEventListener('click', (e) => {
    const p = e.target.closest('[data-lp]'), ed = e.target.closest('[data-le]'), dl = e.target.closest('[data-ld]');
    if (p) placeSymbol(p.dataset.lp); else if (ed) enterSym(ed.dataset.le);
    else if (dl) {
      const n = dl.dataset.ld, tag = '"sym":' + JSON.stringify(n);
      const unwound = unwind();
      const used = JSON.stringify(S.doc.layers).includes(tag) || Object.keys(S.doc.lib).some((k) => k !== n && JSON.stringify(S.doc.lib[k].layers).includes(tag));
      rewind(unwound);
      if (used) { toast('That symbol is still used on the stage or in another symbol. Delete its instances first.'); return; }
      pushUndo(); const p0 = unwind(); delete S.doc.lib[n]; rewind(p0.filter((x) => x !== n)); C.setLib(S.doc.lib);
      commit(); renderLibrary(true); toast('Deleted ' + n + '. Undo brings it back.');
    }
  });
  $('#libSnds').addEventListener('click', (e) => {
    const pl = e.target.closest('[data-sp]'), dl = e.target.closest('[data-sd]');
    if (pl) auditionSound(pl.dataset.sp, pl);
    else if (dl) { stopAudition(); delete S.doc.sounds[dl.dataset.sd]; persistSounds(); refreshSoundSelect(); renderLibrary(true); }
  });
}


/* ---------- report a problem ---------- */
const ISSUES_URL = 'https://github.com/Gap4456/oskyn/issues';
function diagnostics() {
  const d = S.doc, snd = Object.values(d.sounds || {}), sb = snd.reduce((a, x) => a + (x.size || 0), 0);
  const feat = [['indexedDB', typeof indexedDB !== 'undefined'], ['MediaRecorder', typeof MediaRecorder !== 'undefined'], ['WebM VP9', typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/webm;codecs=vp9')], ['MP4', typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported('video/mp4')], ['clipboard', !!(navigator.clipboard && navigator.clipboard.writeText)], ['JSZip', typeof JSZip !== 'undefined']].map((x) => x[0] + ':' + (x[1] ? 'yes' : 'no')).join(' ');
  let layers = d.layers.length, syms = Object.keys(d.lib || {}).length;
  return ['oskyn ' + APP_VERSION + ' (project format ' + PROJECT_VERSION + ')',
    'Browser: ' + navigator.userAgent,
    'Window: ' + innerWidth + '×' + innerHeight + ' @' + (window.devicePixelRatio || 1) + 'x · theme ' + (document.documentElement.dataset.theme || 'auto'),
    'Features: ' + feat,
    'Storage: automatic project/settings/media persistence disabled; manual project files only',
    'Document: ' + d.w + '×' + d.h + ' px, ' + d.fps + ' fps, ' + d.frames + ' frames, ' + layers + ' layers, ' + syms + ' symbols, ' + snd.length + ' sounds (' + (sb / 1048576).toFixed(1) + ' MB)',
    'State: tool ' + S.tool + ', tab ' + S.tab + ', frame ' + fnum(S.frame) + ', inside symbol ' + (S.edit.length ? S.edit.map((e) => e.sym).join(' > ') : 'no') + ', unsaved ' + (unsaved ? 'yes' : 'no'),
    'Recent errors:' + (FCLOG.errs.length ? '\n  ' + FCLOG.errs.join('\n  ') : ' none'),
    'Recent messages:' + (FCLOG.msgs.length ? '\n  ' + FCLOG.msgs.slice(-8).join('\n  ') : ' none')].join('\n');
}
function reportIssueURL(text){
  const url=new URL(ISSUES_URL+'/new');url.searchParams.set('title','oskyn '+APP_VERSION+' problem report');url.searchParams.set('body',text);
  let shortened=false;
  if(url.href.length>7500){
    const suffix='\n\n[Report shortened for the link. Use Copy report to paste the full text.]';let lo=0,hi=text.length;
    while(lo<hi){const mid=Math.ceil((lo+hi)/2);url.searchParams.set('body',text.slice(0,mid)+suffix);if(url.href.length<=7500)lo=mid;else hi=mid-1;}
    url.searchParams.set('body',text.slice(0,lo)+suffix);shortened=true;
  }
  return {url:url.href,shortened};
}
function showReport() {
  const reportText=()=>($('#rpText').value.trim()?$('#rpText').value.trim()+'\n\n':'')+$('#rpDiag').value;
  openModal('Report a problem', '<p style="margin:0 0 6px">Describe what happened and what you expected. Review the description and diagnostic details before posting them to oskyn’s public GitHub Issues page.</p><textarea id="rpText" rows="4" placeholder="What did you do, and what went wrong?" aria-label="What went wrong" style="width:100%;box-sizing:border-box"></textarea><textarea id="rpDiag" rows="10" readonly aria-label="Diagnostic details" style="width:100%;box-sizing:border-box;margin-top:8px;font:11px ui-monospace,monospace"></textarea><div class="hint" id="rpMsg"></div>',
    [{label:'Close'},{label:'Report on GitHub',primary:true,keep:true,fn:()=>{
      const report=reportIssueURL(reportText()),a=document.createElement('a');a.href=report.url;a.target='_blank';a.rel='noopener noreferrer';document.body.appendChild(a);a.click();a.remove();
      $('#rpMsg').textContent='Opening Gap4456/oskyn → Issues. Review the report and click Submit new issue on GitHub. '+(report.shortened?'The link contains shortened text; use Copy report to paste the full report. ':'')+'Nothing is submitted automatically.';
    }},{label:'Copy report',keep:true,fn:async()=>{
      const txt=reportText();let ok=false;
      try{await navigator.clipboard.writeText(txt);ok=true;}catch(_){/* Local files may need the copy fallback. */}
      if(!ok){const t=document.createElement('textarea');t.value=txt;t.style.cssText='position:fixed;left:-10000px;top:0';document.body.appendChild(t);t.select();try{ok=document.execCommand('copy');}catch(_){}t.remove();$('#rpText').focus();}
      $('#rpMsg').textContent=ok?'Copied. Paste it into a new issue at '+ISSUES_URL+'.':'Could not copy automatically. Select the description and diagnostic details above and copy them by hand.';
    }}]);
  $('#rpDiag').value=diagnostics();$('#rpText').focus();
}

/* ---------- keyboard ---------- */
window.addEventListener('keyup',e=>{if(e.key==='Control'&&!S.drag&&['select','node','mirror'].includes(S.tool))stage.style.cursor=TOOLS.find(t=>t.id===S.tool)?.cur||'default';});
const KEYTOOL = { c:"camera", t: 'text', v: 'select', a: 'node', p: 'pen', y: 'pencil', b: 'brush', e: 'eraser', j: 'bone', f: 'fluid', l: 'line', r: 'rect', o: 'ellipse', k: 'bucket', i: 'dropper', h: 'hand', g: 'gradient', m: 'mirror' };
window.addEventListener('keydown', (e) => {
  const t = e.target, tag = (t.tagName || '').toLowerCase();
  const typing = (tag === 'input' && ['text', 'number'].includes(t.type)) || tag === 'select' || tag === 'textarea';
  const mod = e.ctrlKey || e.metaKey, k = e.key;
  if (k === 'Escape') {
    if(!$('#bonePoseGallery').hidden){$('#bonePoseGallery').hidden=true;return;}
    if (modalBg.classList.contains('on')) { closeModal(); return; }
    if (menuEl) { closeMenu(); return; }
    if (typing) { t.blur(); return; }
    if(SK.angleEdit){SK.angleEdit=null;SK.angleHover=null;invalidate();return;}
    if(SK.add||SK.binding||SK.placeReady||SK.rigidPick){SK.rigidPick=null;SK.add=false;SK.binding=false;SK.bindTarget=null;SK.placeReady=false;skeletonPanel();invalidate();return;}
    if (S.bone) { S.bone = null; invalidate(); } else if (S.pen) cancelPen(); else if (S.sel.length) { S.sel = []; S.nodeSel = null; refreshProps(); invalidate(); } else if (S.edit.length) exitSym();
    return;
  }
  if (k === 'F9') { e.preventDefault(); if ($('#ced').classList.contains('on')) closeCed(); else openCed(); return; }
  if (k === 'F8') { e.preventDefault(); if (!modalBg.classList.contains('on')) { convertToSymbol(); setTab('lib'); } return; }
  if (modalBg.classList.contains('on')) return;
  if (typing) { if (k === 'Enter' && tag === 'input') t.blur(); return; }
  if(t.isContentEditable||tag==='input'&&['search','email','password','url','tel'].includes(t.type))return;
  if(timelineShortcut(e))return;
  if(mod&&!e.altKey&&!e.shiftKey&&k.toLowerCase()==='k'&&!t.isContentEditable){
    e.preventDefault();showHelp();return;
  }
  if (!mod && S.tool === 'fluid' && (k === '[' || k === ']')) { e.preventDefault(); const v = S.style.fb.size; window.__fbSet('size', k === ']' ? v + Math.max(1, Math.round(v * 0.15)) : v - Math.max(1, Math.round(v * 0.15))); return; }
  if (!mod && S.tool === 'eraser' && (k === '[' || k === ']')) { e.preventDefault(); const v = S.style.esize || 20; window.__setESize(k === ']' ? v + Math.max(1, Math.round(v * 0.15)) : v - Math.max(1, Math.round(v * 0.15))); return; }
  if (!mod && S.tool === 'brush' && (k === '[' || k === ']')) { e.preventDefault(); const v = S.style.bsize, nv = k === ']' ? v + Math.max(1, Math.round(v * 0.15)) : v - Math.max(1, Math.round(v * 0.15)); window.__setBSize(nv); return; }
  if (k === ' ') {
    e.preventDefault();
    if (tag === 'button') t.blur();
    if (!S.space) { S.space = true; stage.style.cursor = 'grab'; }
    return;
  }
  if (k.startsWith('Arrow')) {
    if (!S.sel.length || S.drag || S.draw || S.playing || e.metaKey || t.isContentEditable || tag === 'input' || document.getElementById('prev').classList.contains('on')) return;
    e.preventDefault();
    if(e.altKey){
      if(e.ctrlKey&&e.shiftKey){
        nudgePivot(k==='ArrowRight'?1:k==='ArrowLeft'?-1:0,k==='ArrowDown'?1:k==='ArrowUp'?-1:0);
        return;
      }
      const step=e.ctrlKey?11.25:e.shiftKey?45:22.5;
      rotateByKey(k==='ArrowRight'||k==='ArrowUp'?step:-step);
      return;
    }
    const s = e.ctrlKey ? 0.1 : e.shiftKey ? 10 : 1;
    nudge(k === 'ArrowLeft' ? -s : k === 'ArrowRight' ? s : 0, k === 'ArrowUp' ? -s : k === 'ArrowDown' ? s : 0);
    return;
  }
  if (mod) {
    const lk = k.toLowerCase();
    if (lk === 'z') { e.preventDefault(); e.shiftKey ? redo() : undo(); }
    else if (lk === 'y') { e.preventDefault(); redo(); }
    // Allow the browser to deliver native copy/cut/paste events and image data.
    else if (lk === 'v' && e.shiftKey && !e.altKey) { e.preventDefault(); pasteAcrossKeys(); }
    else if (lk === 'v' && e.altKey) { e.preventDefault(); pasteClip(true); }
    else if (lk === 'c' || lk === 'x' || lk === 'v') { return; }
    else if (lk === 'd') { e.preventDefault(); duplicateSel(); }
    else if (lk === 'g') { e.preventDefault(); e.shiftKey ? ungroupSel() : groupSel(); }
    else if (lk === 's') { e.preventDefault(); saveProject(); }
    else if (lk === 'a') {
      e.preventDefault();
      if (S.tool === 'node') {
        const one = singleSel();
        if (one && nodeEditable(one.o) && !one.o.rig && !getLayer(one.lid).locked) {
          const keys = kNodeKeys(), seen = new Set(keys);
          one.o.contours.forEach((c, ci) => c.nodes.forEach((n, ni) => {
            const key = ci + ':' + ni;
            if (!seen.has(key)) { keys.push(key); seen.add(key); }
          }));
          S.kNodeSelection = keys;
          if (!S.nodeSel && keys.length) S.nodeSel = kNodeFromKey(keys[keys.length - 1]);
        }
      } else {
        S.sel = [];
        for (const l of layers()) if (l.visible && !l.locked)
          for (const o of C.evalLayerObjs(l, S.frame)) if(!o.deformFrame&&!editorObjectHidden(l.id,o.id))S.sel.push({ lid: l.id, id: o.id });
      }
      refreshProps(); invalidate();
    }
    else if (k === ']' || k === '}') { e.preventDefault(); arrange(e.shiftKey ? 'front' : 'forward'); }
    else if (k === '[' || k === '{') { e.preventDefault(); arrange(e.shiftKey ? 'back' : 'backward'); }
    return;
  }
  if (k === 'F5') {
    e.preventDefault();
    if(e.shiftKey){frameKeyUndo=null;frameAction('rmframe');}
    else {const joined=e.repeat&&frameKeyUndo&&H.stack.at(-1)===frameKeyUndo;frameAction('frame',!!joined);frameKeyUndo=H.stack.at(-1);}
    return;
  }
  if (k === 'F6') { e.preventDefault(); frameAction(e.shiftKey ? 'clearkey' : 'key'); return; }
  if (k === 'F7') { e.preventDefault(); frameAction('blank'); return; }
  if (k === 'Enter') { e.preventDefault(); if (S.pen) finishPen(false); else togglePlay(); return; }
  if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); if(S.tool==='mirror'&&MIR.id){mirrorDelete();return;} if (S.tool === 'node' && kNodeKeys().length && deleteNode()) return; if (S.tool === 'gradient') { kroganGradDelete(); return; } deleteSel(); return; }
  if (k === '+' || k === '=') { zoomAt(stageW / 2, stageH / 2, Math.sqrt(1.25)); return; }
  if (k === '-' || k === '_') { zoomAt(stageW / 2, stageH / 2, 1/Math.sqrt(1.25)); return; }
  if (k === '!') { fitView(); return; }
  if (k === '?') { showHelp(); return; }
  const tl = KEYTOOL[k.toLowerCase()];
  if (tl && !(tl==='bone'&&e.repeat)) {if(tl==='mirror'){if(!e.repeat)mirrorBegin();}else setTool(tl);if(tl==='dropper'&&!e.repeat)screenDropper(e.altKey);}
});
window.addEventListener('keyup', (e) => { if (e.key === ' ' && S.space) { S.space = false; const t = TOOLS.find((x) => x.id === S.tool); stage.style.cursor = t ? t.cur : 'default'; } });

/* ---------- sample animation ---------- */
function buildSample() {
  const d = C.mkDoc();
  d.name = 'Bouncing ball'; d.w = 640; d.h = 360; d.fps = 24; d.frames = 48; d.bg = '#F1F4FA';
  const T = (x, y, sx, sy, r) => ({ x, y, sx: sx == null ? 1 : sx, sy: sy == null ? 1 : sy, r: r || 0 });
  const withKfs = (layer, base, specs) => {
    layer.kfs = specs.map((s) => {
      const o = clone(base);
      o.t = s.t; if (s.fill) o.fill = s.fill; if (s.fa != null) o.fa = s.fa;
      if (s.contours) o.contours = s.contours;
      const k = C.mkKf(s.f, [o]);
      k.tween = s.tw || 'none'; k.ease = { type: s.e || 'linear', amt: s.a == null ? 50 : s.a };
      return k;
    });
  };
  const ground = C.mkLayer('Ground');
  ground.kfs[0].objs.push(C.mkPath([C.rectContour(640, 70, 0)], { fill: '#CFD8EC', stroke: null }, { x: 320, y: 325 }));
  ground.kfs[0].objs.push(C.mkPath([{ closed: false, nodes: [C.node(-320, 0), C.node(320, 0)] }], { fill: null, stroke: '#27304A', sw: 3, cap: 'butt' }, { x: 320, y: 290 }));
  const shadow = C.mkLayer('Shadow');
  withKfs(shadow, C.mkPath([C.ellipseContour(40, 8)], { fill: '#0B1020', fa: 0.12, stroke: null }), [
    { f: 0, t: T(140, 298, 0.5, 0.5), fa: 0.1, tw: 'motion', e: 'in', a: 60 },
    { f: 12, t: T(230, 298, 1.15, 1.15), fa: 0.38, tw: 'motion', e: 'out', a: 60 },
    { f: 24, t: T(320, 298, 0.5, 0.5), fa: 0.1, tw: 'motion', e: 'in', a: 60 },
    { f: 36, t: T(410, 298, 1.15, 1.15), fa: 0.38, tw: 'motion', e: 'out', a: 60 },
    { f: 47, t: T(500, 298, 0.5, 0.5), fa: 0.1 }]);
  const ball = C.mkLayer('Ball');
  withKfs(ball, C.mkPath([C.ellipseContour(36, 36)], { fill: '#FF5A4D', stroke: '#1B2030', sw: 4 }), [
    { f: 0, t: T(140, 70), tw: 'motion', e: 'in', a: 60 },
    { f: 12, t: T(230, 258, 1.22, 0.82), tw: 'motion', e: 'out', a: 60 },
    { f: 24, t: T(320, 70), tw: 'motion', e: 'in', a: 60 },
    { f: 36, t: T(410, 258, 1.22, 0.82), tw: 'motion', e: 'out', a: 60 },
    { f: 47, t: T(500, 70) }]);
  const morph = C.mkLayer('Morph');
  withKfs(morph, C.mkPath([C.rectContour(52, 52, 0)], { fill: '#3F5BFF', stroke: null }), [
    { f: 0, t: T(570, 62, 1, 1, 0), tw: 'shape', e: 'inout', a: 50 },
    { f: 24, t: T(570, 62, 1, 1, 45), fill: '#2FBF8A', contours: [C.ellipseContour(28, 28)], tw: 'shape', e: 'inout', a: 50 },
    { f: 47, t: T(570, 62, 1, 1, 90) }]);
  d.layers = [ground, shadow, ball, morph];
  return C.normalizeDoc(d);
}

/* ---------- init ---------- */
const KROGAN_THEMES = ['sepia', 'light', 'dark', 'cakewalk', 'orange', 'bubblegum', 'cyberpunk', 'acid', 'pirate', 'midnight', 'ocean', 'lava', 'forest', 'lavender', 'solar'];
const KROGAN_THEME_LABELS = {sepia:'iPhone Sepia',light:'Original Light',dark:'Original Dark',cakewalk:'Studio Silver',orange:'Orange Workshop',bubblegum:'Bubblegum Pink',cyberpunk:'Cyberpunk Yellow',acid:'Acid Bass',pirate:'Pirate Terminal',midnight:'Midnight OLED',ocean:'Ocean Candy',lava:'Lava Krogan',forest:'Forest Slime',lavender:'Retro Lavender',solar:'Solar Lemon'};
let kCurrentTheme = 'sepia';
function applyTheme(mode) {
  const selected = KROGAN_THEMES.includes(mode) ? mode : 'sepia';
  kCurrentTheme = selected;
  document.documentElement.setAttribute('data-theme', selected);
  $('#bTheme').title = 'Theme: ' + KROGAN_THEME_LABELS[selected] + ' (click for next theme)';
  $('#bTheme').setAttribute('aria-label', 'Theme: ' + KROGAN_THEME_LABELS[selected]);
  const menu = document.getElementById('kThemeMenu');
  if (menu) menu.querySelectorAll('[data-k-theme]').forEach(el => el.setAttribute('aria-selected', String(el.dataset.kTheme === selected)));
  readTheme();if(S.doc)syncOnionUI();invalidate();
}
function init() {
  $('#bSmart').onclick=()=>editSmartStroke();
  $('#smartColor').onchange=e=>editSmartStroke({color:e.target.value});
  $('#smartWidth').onchange=e=>editSmartStroke({width:clamp(+e.target.value,0.1,200)});
  $('#smartBoth').onchange=e=>editSmartStroke({both:e.target.checked});
  document.title='oskyn '+APP_VERSION;
  initDesktopClose();
  readTheme();
  let theme = 'sepia';
  try {
    const saved = localStorage.getItem(LS_THEME);
    theme = KROGAN_THEMES.includes(saved) ? saved : 'sepia';
  } catch (e) { /* Storage unavailable: use sepia. */ }
  const palette = $('#kThemePalette');
  const menu = $('#kThemeMenu');
  const labels = KROGAN_THEME_LABELS;
  const groups = [ ['Original', ['sepia','light','dark','cakewalk','orange']], ['Theme Lab', KROGAN_THEMES.slice(5)] ];
  for (const [heading, ids] of groups) {
    const h = document.createElement('div'); h.className = 'k-theme-heading'; h.textContent = heading; menu.appendChild(h);
    for (const id of ids) {
      const opt = document.createElement('button'); opt.type = 'button'; opt.className = 'k-theme-opt';
      opt.dataset.kTheme = id; opt.setAttribute('role','option');
      const sw = document.createElement('span'); sw.className = 'k-theme-dot';
      const swatches = {sepia:['#E9E0D1','#7665B2'],light:['#F3F5F8','#3F5BFF'],dark:['#1E222C','#7F95FF'],cakewalk:['#DCE0E3','#65879A'],orange:['#F1E1CF','#C36A27'],bubblegum:['#FFF2FA','#FF168A'],cyberpunk:['#191B28','#E5F000'],acid:['#252D22','#DFFF00'],pirate:['#09120B','#00F45A'],midnight:['#111117','#9A83FF'],ocean:['#EEFCFF','#009DAB'],lava:['#302027','#FF7536'],forest:['#F2FFF0','#3F9D43'],lavender:['#F9F3FF','#8A63D2'],solar:['#FFFCDF','#E79D00']};
      sw.style.background = `linear-gradient(90deg,${swatches[id][0]} 50%,${swatches[id][1]} 50%)`;
      const name = document.createElement('span'); name.textContent = labels[id];
      opt.append(sw,name); opt.addEventListener('click', () => { setTheme(id); closeThemeMenu(); }); menu.appendChild(opt);
    }
  }
  function setTheme(id) { theme = id; try { localStorage.setItem(LS_THEME,id); } catch(e) {} applyTheme(id); }
  function closeThemeMenu() { menu.classList.remove('open'); palette.setAttribute('aria-expanded','false'); }
  palette.addEventListener('click', e => { e.stopPropagation(); const open = menu.classList.toggle('open'); palette.setAttribute('aria-expanded',String(open)); });
  document.addEventListener('pointerdown', e => { if (!menu.contains(e.target) && !palette.contains(e.target)) closeThemeMenu(); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeThemeMenu(); });
  applyTheme(theme);
  $('#bTheme').addEventListener('click', () => {
    const next = KROGAN_THEMES[(KROGAN_THEMES.indexOf(theme) + 1) % KROGAN_THEMES.length];
    setTheme(next);
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { readTheme(); invalidate(); });
  buildTools(); bindProps(); bindEase(); bindTabs(); bindFluid(); bindAlign(); bindLib();
  $('#crumbBack').addEventListener('click', exitSym);
  $('#crumbPreview').addEventListener('click',openSymbolPreview);
  $('#bEditorHide').addEventListener('click',editorHide);
  $('#bHiddenOutlines').addEventListener('click',()=>{const state=editorHideState();state.outlines=!state.outlines;refreshEditorHideButtons();invalidate();});
  $('#bEditorShow').addEventListener('click',()=>editorShow());
  $('#bEditorShow').addEventListener('contextmenu',e=>{e.preventDefault();editorShowMenu(e.currentTarget);});
  $('#bPreview').addEventListener('click', openPreview);
  bindCed();
  initTimelineResize();
  $('#prevClose').addEventListener('click', () => { $('#prev').classList.remove('on'); $('#prevFrame').srcdoc = ''; });
  $('#prevRestart').addEventListener('click', () => { $('#prevErr').textContent = ''; $('#prevFrame').srcdoc = previewHTML(previewDocument||S.doc); });
  const kfHere = () => { const l = curLayer(); return l && C.kfAt(l, S.frame); };
  $('#kfScript').addEventListener('input', (e) => { const k = kfHere(); if (!k) return; beginEditOnce(); k.script = e.target.value; if (!k.script.trim()) delete k.script; invalidate(); clearTimeout(saveTimer); saveTimer = 0; drawTimeline(); });
  $('#kfLabel').addEventListener('input', (e) => { const k = kfHere(); if (!k) return; beginEditOnce(); k.label = e.target.value.trim(); if (!k.label) delete k.label; clearTimeout(saveTimer); saveTimer = 0; });
  const clipEdit = (fn) => {
    const one = singleSel(); if (!one || one.o.kind !== 'clip') return;
    beginEditOnce(); C.ensureEditable(getLayer(one.lid), S.frame);
    const o = findEditable(one.lid, one.id); if (!o) return;
    fn(o); markDirty(); invalidate(); clearTimeout(saveTimer); saveTimer = 0;
  };
  $('#itype').addEventListener('change', (e) => { clipEdit((o) => { const v = e.target.value; o.mc = v === 'mc'; if (v === 'btn') { o.btn = true; o.mode = 'single'; o.first = 0; } else delete o.btn; if (o.mc) { o.mode = 'loop'; o.first = 0; } }); refreshProps(); });
  $('#iscript').addEventListener('input', (e) => { const v = e.target.value; clipEdit((o) => { if (v.trim()) o.script = v; else delete o.script; }); });
  $('#dlang').addEventListener('change', (e) => { beginEditOnce(); if (e.target.value === 'as1') S.doc.lang = 'as1'; else delete S.doc.lang; commit(); });
  $('#imode').addEventListener('change', (e) => clipEdit((o) => { o.mode = e.target.value; }));
  $('#ifirst').addEventListener('input', (e) => { const v = parseInt(e.target.value, 10); if (v >= 1) clipEdit((o) => { o.first = Math.min(v - 1, Math.max(0, ((S.doc.lib[o.sym] || {}).frames || 1) - 1)); }); });
  $('#iname').addEventListener('input', (e) => {
    const one = singleSel();
    if (!one || (one.o.kind !== 'clip' && one.o.kind !== 'text')) return;
    beginEditOnce(); C.ensureEditable(getLayer(one.lid), S.frame);
    const o = findEditable(one.lid, one.id); if (!o) return;
    o.name = e.target.value.trim().replace(/[^\w$]/g, '_');
    if (!o.name) delete o.name;
    clearTimeout(saveTimer); saveTimer = 0;
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#prev').classList.contains('on')) { $('#prevClose').click(); } }, true);
  S.doc=C.mkDoc();S.doc.name='Untitled';
  S.doc.sounds = S.doc.sounds || {}; S.doc.images = S.doc.images || {};
  C.setLib(S.doc.lib); C.setImages(S.doc.images); C.onImageLoad = () => invalidate(); restoreSounds(); restoreImages();
  S.layerId = S.doc.layers[S.doc.layers.length - 1].id;
  resizeStage(); fitView(); setTool('select'); setPlayIcon();
  const ro = new ResizeObserver(() => { const first = !stageW; resizeStage(); if (first || S.autoFit) fitView(); });
  ro.observe($('#stagewrap'));
  window.addEventListener('resize', () => { resizeStage(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => invalidate());
  refreshAll();
  $('#swFill').value = S.style.fill; $('#swStroke').value = S.style.stroke;
  $('#pRecord').addEventListener('click', () => recordSetArmed(!REC.armed));
  $('#pRecordAudio').addEventListener('click', () => {
    if(REC.running)recordStop();
    recordAudioCancelWait();REC_AUDIO.enabled=!REC_AUDIO.enabled;
    try{sessionPrefs.setItem('onionskyn.recordAudio',REC_AUDIO.enabled?'1':'0');}catch(_){}
    recordAudioSync();recordSync();
    if(REC_AUDIO.enabled&&REC.armed){recordAudioPrepare();if(!recordAudioRecords().length)toast('Add a sound in Library, then assign it to a keyframe in Frame → Sound.');}
    else {recordAudioStop();if(REC_AUDIO.context?.state==='running')REC_AUDIO.context.suspend().catch(()=>{});}
  });
  recordAudioSync();
  recordSync();
  $('#pLoop').addEventListener('click', (e) => { S.loop = !S.loop; e.currentTarget.setAttribute('aria-pressed', String(S.loop)); });
  $('#pPlay').addEventListener('click', togglePlay);
  $('#pFirst').addEventListener('click', () => { stopPlay(); setFrame(0); });
  $('#pLast').addEventListener('click', () => { stopPlay(); setFrame(S.doc.frames - 1); });
  $('#pPrev').addEventListener('click', () => { stopPlay(); setFrame(S.frame - 1); });
  $('#pNext').addEventListener('click', () => { stopPlay(); setFrame(S.frame + 1); });
  $('#bUndo').addEventListener('click', undo); $('#bRedo').addEventListener('click', redo);
  $('#pUndo').addEventListener('click', undo); $('#pRedo').addEventListener('click', redo);
  // KROGAN: experimental boolean operations, polygon-preview stage.
  $('#mPath').addEventListener('click', () => {
    if (menuAnchor === $('#mPath')) { closeMenu(); return; }
    showMenu($('#mPath'), [
      { label: 'To Bitmap', fn: convertToBitmap },
      '-',
      { label: 'Union (experimental)', fn: () => kroganPathBoolean('union'), disabled:selEval().some(s=>s.o.kind==='image') },
      { label: 'Difference (experimental)', fn: () => kroganPathBoolean('difference') },
      { label: 'Division (experimental)', fn: () => kroganPathBoolean('division') },
      { label: selEval().some(s=>s.o.kind==='image')?'Intersection (bitmap pixels)':'Intersection (top color)', fn: () => kroganPathBoolean('intersection') },
      { label: 'Intersection + bottom duplicate', fn: () => kroganPathBoolean('intersection-bottom') },
      '-',
      { label: 'Simplify (preserve shape)', fn: kroganPathSimplify, keepOpen: true }
    ]);
  });

  mirrorUI();
  deformUI();
  skeletonBindUI();
  gridSync();
  $('#bGrid').addEventListener('click', () => { GRID.visible = !GRID.visible; if (!GRID.visible) GRID.snap = false; gridSync(); gridSave(); invalidate(); });
  $('#bGridSnap').addEventListener('click', () => { if (!GRID.visible) return; GRID.snap = !GRID.snap; gridSync(); invalidate(); });
  $('#bGridOptions').addEventListener('click', openGridOptions);
  $('#zIn').addEventListener('click', () => zoomAt(stageW / 2, stageH / 2, Math.sqrt(1.25)));
  $('#zOut').addEventListener('click', () => zoomAt(stageW / 2, stageH / 2, 1/Math.sqrt(1.25)));
  $('#zVal').title='Zoom presets (Shift+1 fits the stage)';
  $('#zVal').addEventListener('click',e=>showMenu(e.currentTarget,[{label:'Fit stage',fn:fitView},'-',...[12.5,18,25,35,50,70,100,112,125,140,175,200,280,400,560,800,1600,3200,6400,MAX_STAGE_ZOOM*100].map(n=>({label:n+'%',fn:()=>zoomAt(stageW/2,stageH/2,n/100/S.view.z)}))]));
  $('#bHelp').addEventListener('click', showHelp);
  $('#bProps').addEventListener('click', () => { const on = document.body.classList.toggle('props-open'); $('#bProps').setAttribute('aria-pressed', String(on)); setTimeout(() => { resizeStage(); }, 200); });
  $('#lAdd').addEventListener('click', () => layerOp('add')); $('#lDup').addEventListener('click', () => layerOp('dup'));
  $('#lMask').addEventListener('click', toggleMask);
  $('#lUp').addEventListener('click', () => layerOp('up')); $('#lDown').addEventListener('click', () => layerOp('down')); $('#lDel').addEventListener('click', () => layerOp('del'));
  $('#mFile').addEventListener('click', (e) => showMenu(e.currentTarget, [
    { label: 'New animation', fn: newOpenProject },
    { label: 'Load sample animation', fn: () => openProjectDoc(buildSample()) },
    '-',
    { label: 'Open project or .fla…', fn: pickFile },
    { label: 'Import image…', fn: () => $('#imgIn').click() },
    { label: 'Save project', kbd: 'Ctrl+S', fn: saveProject },
    '-',
    { label: 'Library & sounds…', fn: () => setTab('lib') },
    '-',
    { label: 'Report a problem…', fn: showReport }
  ]));
  $('#mExport').addEventListener('click', (e) => { exitAllSyms(); showMenu(e.currentTarget, [
    { label: 'Export settings…', fn: () => openExport() },
    '-',
    { label: 'HTML5 player…', fn: () => openExport('html') },
    { label: 'Animated GIF…', fn: () => openExport('gif') },
    { label: 'Image (this frame)…', fn: () => openExport('img') },
    { label: 'Sprite sheet…', fn: () => openExport('sheet') },
    { label: 'Image sequence…', fn: () => openExport('seq') },
    { label: 'Video…', fn: () => openExport('vid') }
  ]); });
  toast('Autosave is off. Use File → Save project (Ctrl+S).');
  if (window.__FC_TEST) window.__FC = { renderFrameCanvas, snap, H, S, C, toggleMask, openExport, buildPlayer, brushOutline, fluidOutline, fbSet, gradPts, w2s, gradDown, refreshProps, setTab, alignSel, distribute, convertToSymbol, renderLibrary, frameAction, setFrame, setTool, importFLAFile, openFile, exportDialog, loadDoc, buildSample };
}
init();


/* KROGAN Color Lab V2: separate user and document palettes. */
(function kroganColorLab(){
  const lab=document.getElementById('kColorLab');if(!lab)return;
  const basic=Array.from({length:12},(_,i)=>{const v=Math.round(255*(1-i/11)).toString(16).padStart(2,'0');return ('#'+v+v+v).toUpperCase();}).concat([.92,.8,.67,.5,.38,.26,.14].flatMap(l=>Array.from({length:12},(_,i)=>{const v=l+Math.min(l,1-l);return hsv(i*30,v?2*(1-l/v):0,v);})));
  const nativeColorPicker=()=>document.body.classList.contains('oskyn-mobile')||/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  const $k=id=>document.getElementById(id),valid=x=>typeof x==='string'&&/^#[0-9a-f]{6}$/i.test(x),norm=x=>x.toUpperCase();
  let target=null,selected='#FFFFFF',hue=0,sat=0,val=1,manual=Array(16).fill(null),lastDoc=null,drag=null;
  try{const saved=JSON.parse(sessionPrefs.getItem('os_krogan_colors_v6')||'null');if(Array.isArray(saved)){const seen=new Set();manual=saved.slice(0,16).map(x=>{if(!valid(x)||seen.has(norm(x)))return null;seen.add(norm(x));return norm(x)}).concat(Array(16).fill(null)).slice(0,16)}}catch(_){}
  function persist(){try{sessionPrefs.setItem('os_krogan_colors_v6',JSON.stringify(manual))}catch(_){}}
  function usedColors(){const found=new Set(),seen=new WeakSet();let scanned=0;
    function scan(v,depth){if(!v||depth>24||scanned++>160000||typeof v!=='object'||seen.has(v))return;seen.add(v);
      if(Array.isArray(v)){for(const t of v)scan(t,depth+1);return;}
      for(const [k,t] of Object.entries(v)){if(['fill','stroke','c','color','bg','fill2'].includes(k)&&valid(t))found.add(norm(t));if(t&&typeof t==='object'&&!['images','sounds','data','kroganProjectColors'].includes(k))scan(t,depth+1)}
    }scan(S.doc,0);return [...found];
  }
  // Project slots retain their exact indices. null is a genuine empty slot.
  function palette(){const doc=S.doc;if(!doc)return [];
    if(lastDoc!==doc){lastDoc=doc;const raw=doc.kroganProjectColors;
      doc.kroganProjectColors=Array.isArray(raw)&&raw.every(x=>x===null||valid(x))
        ?raw.map(x=>x===null?null:norm(x)):[];
    }
    if(!Array.isArray(doc.kroganProjectColors))doc.kroganProjectColors=[];
    return doc.kroganProjectColors;
  }
  // Collect only actual document colors; never collect a color just because
  // the user is dragging the hue/saturation controls.
  function syncUsed(){const p=palette();const present=new Set(p.filter(Boolean));
    for(const c of usedColors())if(!present.has(c)){p.push(c);present.add(c)}
    return p;
  }
  function remove(holder,idx){if(holder==='custom'){manual[idx]=null;persist()}
    else if(holder==='project'){palette()[idx]=null}render()}
  function insert(holder,idx,color,from){if(!valid(color)||holder==='basic')return;
    const c=norm(color),arr=holder==='custom'?manual:palette();
    if(from&&from.holder===holder&&from.idx===idx)return;
    // One occurrence per section; moving a duplicate reuses its existing slot.
    let sourceIdx=from&&from.holder===holder?from.idx:-1;
    const duplicate=arr.indexOf(c);
    if(duplicate>=0&&duplicate!==sourceIdx){if(sourceIdx>=0)arr[sourceIdx]=null;sourceIdx=duplicate}
    const existing=arr[idx];
    if(sourceIdx>=0&&sourceIdx<arr.length)arr[sourceIdx]=null;
    if(existing===null||existing===undefined){arr[idx]=c}
    else if(existing===c){arr[idx]=c}
    else{
      let gap=arr.findIndex((x,j)=>j>idx&&x===null);
      if(gap<0){if(holder==='custom'){protest('Custom palette is full (16 colors).');if(sourceIdx>=0)arr[sourceIdx]=c;render();return}gap=arr.length;arr.push(null)}
      for(let j=gap;j>idx;j--)arr[j]=arr[j-1];
      arr[idx]=c;
    }
    if(from&&from.holder!==holder){const source=from.holder==='custom'?manual:palette();
      if(source[from.idx]===c)source[from.idx]=null;
    }
    if(holder==='custom')persist();
    if(from?.holder==='custom')persist();
    render();
  }
  function swatch(color,holder,idx,used){const b=document.createElement('button');b.type='button';b.className='kswatch';b.style.background=color||'var(--cell)';b.setAttribute('aria-label',color||'Empty color slot');b.setAttribute('aria-pressed',String(!!color&&norm(color)===norm(selected)));b.title=(color||'Empty slot')+(holder==='project'&&!used?' (not used in project)':'');if(color&&norm(color)===norm(selected))b.classList.add('selected');if(holder==='custom')b.classList.add('kcustom');if(holder==='project'&&color&&!used)b.classList.add('kunused');
    b.addEventListener('click',e=>{if(e.ctrlKey)return;if(color)apply(color);else if(holder==='custom')saveAt(idx)});
    b.addEventListener('dblclick',e=>{if(e.ctrlKey&&holder!=='basic'){e.preventDefault();remove(holder,idx)}});
    b.addEventListener('pointerdown',e=>{if(!e.ctrlKey||e.button!==0||!color||holder==='basic')return;drag={holder,idx,color,pointer:e.pointerId,startX:e.clientX,startY:e.clientY,active:false};});
    b.addEventListener('pointermove',e=>{if(!drag||drag.pointer!==e.pointerId)return;if(Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>6)drag.active=true;});
    return b;
  }
  function compactProject(){
    const p=palette();
    // Preserve order and the used/unused status, which is derived from document objects.
    const kept=p.filter(c=>c!==null);
    if(kept.length===p.length)return;
    p.splice(0,p.length,...kept);
    render();
  }
  function render(){const used=new Set(usedColors()),p=palette(),tones=$k('kBasic');if(!tones.children.length)tones.replaceChildren(...basic.map((c,i)=>swatch(c,'basic',i,true)));for(let i=0;i<basic.length;i++){const active=basic[i]===selected;tones.children[i].classList.toggle('selected',active);tones.children[i].setAttribute('aria-pressed',String(active));tones.children[i].tabIndex=active||i===0&&!basic.includes(selected)?0:-1;}$k('kCustom').replaceChildren(...manual.map((c,i)=>swatch(c,'custom',i,true)));
    const project=$k('kProject');project.replaceChildren(...p.map((c,i)=>swatch(c,'project',i,used.has(c))));
    const none=document.createElement('button');none.type='button';none.id='kNone';none.className='kswatch knone';none.textContent='×';
    const channel=target&&(['fillC','swFill'].includes(target.id)?'fill':['strokeC','swStroke'].includes(target.id)?'stroke':null);
    none.disabled=!channel;none.title=channel?'No '+channel:'None applies to Fill or Stroke';none.setAttribute('aria-label',channel?'No '+channel:'No color');none.setAttribute('aria-pressed',String(!!channel&&!$k(channel+'On').checked));
    none.addEventListener('click',()=>{
      if(!channel)return;editGesture=false;
      styleEdit({[channel+'On']:false},o=>{o[channel]=null;});syncStyleUI();render();
    });project.appendChild(none);
    // Show Compact only if there are genuine empty slots. It follows the final swatch.
    if(p.some(c=>c===null)){
      const btn=document.createElement('button');btn.type='button';btn.className='kcompact';btn.textContent='Compact';btn.title='Remove empty project slots without changing color order';
      btn.addEventListener('click',compactProject);project.appendChild(btn);
    }
    $k('kPreview').style.background=selected;$k('kHex').value=selected;drawSpectrum()}
  function rgbToHsv(hex){
    const [r,g,b]=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255),mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn;
    let h=0;if(d){if(mx===r)h=((g-b)/d)%6;else if(mx===g)h=(b-r)/d+2;else h=(r-g)/d+4;h=(h*60+360)%360}
    return [h,mx?d/mx:0,mx];
  }
  function setSelected(color,commit=true,preserveHSV=false){
    if(!valid(color))return;
    selected=norm(color);if(!preserveHSV){const next=rgbToHsv(selected);if(next[1]>0)hue=next[0];sat=next[1];val=next[2];}
    $k('kHue').value=String(Math.round(hue));$k('kPreview').style.background=selected;$k('kHex').value=selected;
    if(commit&&target){
      target.value=selected;
      target.dispatchEvent(new Event('input',{bubbles:true}));
      target.dispatchEvent(new Event('change',{bubbles:true}));
      // A property-tab color picker can change a selected object, but the toolbar
      // swatch must also change so the NEXT shape uses the same fill color.
      if(target.id==='fillC'||target.id==='swFill'){
        const toolbar=$k('swFill');if(toolbar&&toolbar!==target){toolbar.value=selected;toolbar.dispatchEvent(new Event('input',{bubbles:true}));}
      }
    }
    render();
  }
  function apply(color){setSelected(color,true)}
  function saveAt(idx){const c=norm(selected);if(manual.includes(c)){toast('Color already exists in Custom.');return}if(idx<0||idx>=16){protest('Custom palette is full.');return}manual[idx]=c;persist();render()}
  window.gradientProjectColours=usedColors;
  window.kroganSyncProjectPalette=()=>syncUsed();
  function close(){lab.classList.remove('on');target=null}
  function hsv(h,s,v){const f=n=>{const k=(n+h/60)%6;return Math.round(255*(v-v*s*Math.max(Math.min(k,4-k,1),0)))};return '#'+[f(5),f(3),f(1)].map(n=>n.toString(16).padStart(2,'0')).join('').toUpperCase()}
  function drawSpectrum(){
    const cv=$k('kSpectrum'),ctx=cv.getContext('2d'),w=cv.width,h=cv.height;
    ctx.fillStyle=hsv(hue,1,1);ctx.fillRect(0,0,w,h);
    const white=ctx.createLinearGradient(0,0,w,0);white.addColorStop(0,'#fff');white.addColorStop(1,'#ffffff00');ctx.fillStyle=white;ctx.fillRect(0,0,w,h);
    const black=ctx.createLinearGradient(0,0,0,h);black.addColorStop(0,'#00000000');black.addColorStop(1,'#000');ctx.fillStyle=black;ctx.fillRect(0,0,w,h);
    ctx.beginPath();ctx.arc(sat*(w-1),(1-val)*(h-1),5,0,Math.PI*2);ctx.strokeStyle='#111';ctx.lineWidth=4;ctx.stroke();ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.stroke();
    cv.setAttribute('aria-valuenow',String(Math.round(sat*100)));cv.setAttribute('aria-valuetext',Math.round(sat*100)+'% saturation, '+Math.round(val*100)+'% brightness');
  }
  function open(input){syncUsed();target=input;selected=valid(input.value)?norm(input.value):'#FFFFFF';[hue,sat,val]=rgbToHsv(selected);$k('kHue').value=String(Math.round(hue));render();lab.classList.add('on');const r=input.getBoundingClientRect(),width=286;lab.style.left=Math.max(8,Math.min(r.left,innerWidth-width-8))+'px';lab.style.top=Math.max(8,Math.min(r.bottom+5,innerHeight-lab.offsetHeight-8))+'px'}
  let swatchPress=false;
  document.addEventListener('pointerdown',e=>{const input=e.target.closest?.('input[type="color"]');if(input&&!lab.contains(input)){if(nativeColorPicker()){swatchPress=false;close();return;}swatchPress=true;e.preventDefault();e.stopImmediatePropagation();open(input);return}swatchPress=false},true);
  document.addEventListener('pointermove',e=>{if(drag&&drag.pointer===e.pointerId&&Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)>6)drag.active=true},true);
  document.addEventListener('pointerup',e=>{if(!drag)return;const d=drag;drag=null;if(!d.active)return;const hit=document.elementFromPoint(e.clientX,e.clientY)?.closest?.('.kswatch');const parent=hit?.parentElement;const holder=parent?.id==='kCustom'?'custom':parent?.id==='kProject'?'project':null;if(holder){const idx=[...parent.children].indexOf(hit);insert(holder,idx,d.color,d)}e.preventDefault()},true);
  document.addEventListener('click',e=>{const input=e.target.closest?.('input[type="color"]');if(input&&!lab.contains(input)){if(nativeColorPicker()){swatchPress=false;close();return;}e.preventDefault();e.stopImmediatePropagation();if(!swatchPress)open(input);swatchPress=false;return}if(swatchPress){swatchPress=false;e.preventDefault();e.stopImmediatePropagation();return}if(lab.classList.contains('on')&&!lab.contains(e.target))close()},true);
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&lab.classList.contains('on')){e.stopImmediatePropagation();close()}},true);
  $k('kColorClose').addEventListener('click',close);
  lab.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')e.stopPropagation();});
  $k('kBasic').addEventListener('keydown',e=>{
    const buttons=[...$k('kBasic').children],index=buttons.indexOf(e.target);if(index<0)return;
    const steps={ArrowLeft:-1,ArrowRight:1,ArrowUp:-12,ArrowDown:12};let next;
    if(e.key in steps)next=Math.max(0,Math.min(basic.length-1,index+steps[e.key]));else if(e.key==='Home')next=0;else if(e.key==='End')next=basic.length-1;else return;
    e.preventDefault();e.stopPropagation();apply(basic[next]);buttons[next].focus({preventScroll:true});
  });
  $k('kHue').addEventListener('input',e=>{hue=Number(e.target.value);setSelected(hsv(hue,sat,val),true,true)});
  const spectrum=$k('kSpectrum');
  function spectrumPick(e){const r=spectrum.getBoundingClientRect();sat=Math.max(0,Math.min(1,(e.clientX-r.left)/r.width));val=1-Math.max(0,Math.min(1,(e.clientY-r.top)/r.height));setSelected(hsv(hue,sat,val),true,true)}
  spectrum.addEventListener('pointerdown',e=>{spectrum.focus({preventScroll:true});spectrum.setPointerCapture(e.pointerId);spectrumPick(e)});
  spectrum.addEventListener('pointermove',e=>{if(spectrum.hasPointerCapture(e.pointerId))spectrumPick(e)});
  spectrum.addEventListener('pointerup',e=>{if(spectrum.hasPointerCapture(e.pointerId))spectrum.releasePointerCapture(e.pointerId)});
  spectrum.addEventListener('pointercancel',e=>{if(spectrum.hasPointerCapture(e.pointerId))spectrum.releasePointerCapture(e.pointerId)});
  spectrum.addEventListener('keydown',e=>{
    const step=e.shiftKey ? .1 : .01;
    if(e.key==='ArrowLeft')sat=Math.max(0,sat-step);else if(e.key==='ArrowRight')sat=Math.min(1,sat+step);else if(e.key==='ArrowUp')val=Math.min(1,val+step);else if(e.key==='ArrowDown')val=Math.max(0,val-step);else return;
    e.preventDefault();e.stopPropagation();setSelected(hsv(hue,sat,val),true,true);
  });
  $k('kApply').addEventListener('click',()=>apply($k('kHex').value));$k('kHex').addEventListener('keydown',e=>{if(e.key==='Enter')apply(e.target.value)});$k('kSave').addEventListener('click',()=>saveAt(manual.findIndex(x=>!x)));
})();
function showBackupReminder(){
  const key='oskyn.hideBackupReminder';
  const counter='oskyn.backupLaunchCount';
  let occasional=false;
  try{
    const previous=Number(localStorage.getItem(counter));
    const launch=Number.isInteger(previous)&&previous>=0&&previous<10?previous+1:1;
    localStorage.setItem(counter,String(launch%10));
    occasional=localStorage.getItem(key)==='1';
    if(occasional&&launch!==10)return;
  }catch{}
  const body=openModal('Backup reminder',
    '<p style="font-size:16px;line-height:1.45;margin:4px 0 12px"><strong>Back up your projects before opening them in Oskyn!</strong></p>'+
    '<label style="display:flex;align-items:center;gap:10px;min-height:44px;cursor:pointer">'+
    '<input id="skipBackupReminder" type="checkbox" style="width:20px;height:20px;margin:0">Remind me only every 10th time I open Oskyn</label>',
    [{label:'Continue',primary:true,fn:()=>{
      try{
        if(body.querySelector('#skipBackupReminder').checked)localStorage.setItem(key,'1');
        else localStorage.removeItem(key);
      }catch{toast('Could not save this preference in your browser.');}
    }}]);
  body.querySelector('#skipBackupReminder').checked=occasional;
}
showBackupReminder();

})();
