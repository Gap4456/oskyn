// Timeline edits write ordinary objects only. No live constraints or new keys.
function selectFrameArt(layer,frame){
  S.fsel=null;
  selectLayer(layer.id);
  setFrame(frame);
  setTool('select');
  S.nodeSel=null; S.multiNodeRefs=[];
  S.sel=layer.locked||!layer.visible?[]:C.evalLayerObjs(layer,frame)
    .filter(o=>!o.deformFrame&&!editorObjectHidden(layer.id,o.id))
    .map(o=>({lid:layer.id,id:o.id}));
  autoTab('obj');refreshProps();invalidate();
  if(layer.locked||!layer.visible)toast('Choose a visible, unlocked layer.');
}
function pasteAcrossKeys(){
  const range=fselInfo(),l=curLayer();
  if(REC.armed||S.playing)return toast('Stop playback and recording first.');
  if(!range||!l||!range.layers.includes(l)||!l.visible||l.locked)
    return toast('Select a frame range on the destination layer with Shift + click.');
  if(!S.clipboard.length||!objectTransfer||objectTransfer.source!==clipboardDocumentId())
    return toast('Copy objects in this project first.');
  if(pasteWouldCreateSymbolCycle({startObjs:S.clipboard}))return protest('A symbol cannot contain itself.');
  const keys=l.kfs.filter(k=>k.f>=range.a&&k.f<=range.b);
  if(!keys.length)return toast('No existing keys in this range.');
  const dest=frameSpaceMatrix();
  if(!dest||!clipboardSpace)return toast('Paste in place requires a unique symbol instance.');
  const placement=mmul(minv(dest),clipboardSpace);
  const copies=new Map();
  for(const src of S.clipboard){
    const c=clone(src); c.id=uid();
    C.setObjMatrix(c,mmul(placement,matOf(c.t)));
    copies.set(src.id,c);
  }
  preparePasteCopies(copies,placement);
  pushUndo();
  for(const k of keys)k.objs.push(...clone([...copies.values()]));
  setTool('select');
  if(!keys.some(k=>k.f===S.frame))setFrame(keys[0].f);
  S.sel=[...copies.values()].map(o=>({lid:l.id,id:o.id}));
  commit();toast('Pasted into '+keys.length+' existing keys.');
}

const attachment=(()=>{
  let pick=null;
  const button=$('#attachPoint');
  function cancel(){
    pick=null;
    button.setAttribute('aria-pressed','false');
    invalidate();
  }
  function valid(){
    return pick&&S.tool==='select'&&S.doc===pick.doc&&S.frame===pick.frame&&
      getLayer(pick.layer.id)===pick.layer&&!pick.layer.locked&&pick.layer.visible&&
      singleSel()?.id===pick.source.id&&!S.playing&&!REC.armed;
  }
  function bound(o){return o.skel||o.rig||o.skin||o.bind||o.sbind||o.deformFrame;}
  function pivot(o){return mapply(matOf(o.t),...getPivot(o));}
  function begin(){
    if(pick)return cancel();
    const sel=singleSel(),layer=sel&&getLayer(sel.lid);
    if(!layer||layer.locked||!layer.visible||REC.armed||S.playing)
      return toast('Select one object or group on an unlocked layer.');
    const source=C.kfAt(layer,S.frame)?.objs.find(o=>o.id===sel.id);
    if(!source)return toast('Start on an existing keyframe of the selected object.');
    if(bound(source))return toast('Select an object without a bone binding.');
    const points=[];
    for(const l of layers().slice().reverse())if(l.visible){
      for(const o of C.evalLayerObjs(l,S.frame).slice().reverse()){
        if(o.kind!=='path'||o.deformFrame||editorObjectHidden(l.id,o.id)||(l===layer&&o.id===source.id))continue;
        const m=matOf(o.t);
        o.contours.forEach((c,ci)=>c.nodes.forEach((n,ni)=>{
          points.push({layer:l,id:o.id,ci,ni,count:c.nodes.length,closed:c.closed,xy:mapply(m,n.x,n.y)});
        }));
      }
    }
    if(!points.length)return toast('No other visible vector nodes in this frame.');
    pick={layer,source,points,doc:S.doc,frame:S.frame};
    button.setAttribute('aria-pressed','true');
    toast('Click a highlighted vector node · Esc to cancel');invalidate();
  }
  function draw(){
    if(!pick)return;
    if(!valid()){cancel();return;}
    sctx.save();sctx.setTransform(dpr,0,0,dpr,0,0);
    sctx.lineWidth=1.5;sctx.fillStyle='#56ffe4';sctx.strokeStyle='#122240';
    for(const p of pick.points){
      const [x,y]=w2s(...p.xy);
      sctx.beginPath();sctx.arc(x,y,4,0,Math.PI*2);sctx.fill();sctx.stroke();
    }
    sctx.restore();
  }
  // Follow the same correspondence as Shape Tween, in either direction.
  function targetIds(point,frame){
    const ks=point.layer.kfs,start=C.kfIndexAt(point.layer,frame);
    const ids=new Map([[ks[start],point.id]]);
    for(const step of [-1,1]){
      let id=point.id;
      for(let i=start;ks[i+step];i+=step){
        const next=ks[i+step];
        if(!next.objs.some(o=>o.id===id)){
          const pairs=C.tweenPairs(ks[Math.min(i,i+step)],ks[Math.max(i,i+step)]);
          const pair=[...pairs].find(([a,b])=>(step>0?a:b).id===id);
          if(!pair)continue;
          id=pair[step>0?1:0].id;
        }
        ids.set(next,id);
      }
    }
    return ids;
  }
  function dialog(state,point){
    const {layer,source,frame}=state,ids=targetIds(point,frame),range=fselInfo();
    const useRange=range?.layers.includes(layer);
    const from=useRange?range.a:frame,to=useRange?range.b:S.doc.frames-1;
    const field=(id,value)=>'<input type="number" id="'+id+'" min="1" max="'+S.doc.frames+'" value="'+(value+1)+'">';
    const body=openModal('Attachment Point',
      '<div class="grid2"><label>From '+field('attachFrom',from)+'</label><label>To '+field('attachTo',to)+'</label></div>'+
      '<label class="chk"><input type="checkbox" checked id="attachOffset"> Keep offset</label>'+
      '<p class="hint">Only existing keys on the selected object’s layer are updated. Positions stay editable.</p><p id="attachCount" role="status"></p>',
      [{label:'Cancel'},{label:'Apply',primary:true,keep:true,fn:()=>plan(true)}]);
    function plan(apply){
      const a=$('#attachFrom').valueAsNumber-1,b=$('#attachTo').valueAsNumber-1;
      const changes=[];
      let skipped=0;
      const offset=pivot(source).map((v,i)=>$('#attachOffset').checked?v-point.xy[i]:0);
      if(Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&a<=b&&b<S.doc.frames){
        for(const k of layer.kfs){
          if(k.f<a||k.f>b)continue;
          const id=ids.get(C.kfFor(point.layer,k.f));
          const target=id&&C.evalLayerObjs(point.layer,k.f).find(o=>o.id===id);
          const contour=target?.contours?.[point.ci],node=contour?.nodes[point.ni];
          const old=k.objs.find(o=>o.id===source.id);
          if(!node||contour.nodes.length!==point.count||contour.closed!==point.closed||
             (old&&(bound(old)||old.kind!==source.kind))){skipped++;continue;}
          const xy=mapply(matOf(target.t),node.x,node.y);
          const obj=old||source,origin=pivot(obj);
          changes.push({k,old,x:obj.t.x+xy[0]+offset[0]-origin[0],y:obj.t.y+xy[1]+offset[1]-origin[1]});
        }
      }
      $('#attachCount').textContent=changes.length+' keys'+(skipped?' · '+skipped+' skipped (missing or incompatible node/object)':'');
      $('#mFoot .primary').disabled=!changes.length;
      if(!apply||!changes.length)return;
      pushUndo();
      for(const {k,old,x,y} of changes){
        const obj=old||clone(source);
        obj.t.x=x;obj.t.y=y;
        if(!old)k.objs.push(obj);
      }
      closeModal();commit();toast('Placed on '+changes.length+' keys · Free to edit');
    }
    body.addEventListener('input',()=>plan(false));plan(false);
  }
  button.addEventListener('click',begin);
  window.addEventListener('keydown',e=>{
    if(pick&&e.key==='Escape'){e.preventDefault();e.stopImmediatePropagation();cancel();}
  },true);
  stage.addEventListener('pointerdown',e=>{
    if(!pick||!valid()||e.button!==0||S.space)return;
    e.preventDefault();e.stopImmediatePropagation();
    const {sx,sy}=stagePt(e);
    let best=null,dist=11;
    for(const p of pick.points){
      const [x,y]=w2s(...p.xy),r=Math.hypot(sx-x,sy-y);
      if(r<dist){best=p;dist=r;}
    }
    if(!best)return toast('Click a highlighted node or press Esc.');
    const state=pick;cancel();dialog(state,best);
  },true);
  return {draw};
})();
