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
  function bound(o){return o.nodePins?.length||o.skel||o.rig||o.skin||o.bind||o.sbind||o.deformFrame;}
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
          points.push({layer:l,id:o.id,ci,ni,contour:c,mid:n.mid,count:c.nodes.length,closed:c.closed,xy:mapply(m,n.x,n.y)});
        }));
      }
    }
    dialog({layer,source,points,doc:S.doc,frame:S.frame},null);
  }
  function choosePoint(state){
    closeModal();
    pick=state;
    button.setAttribute('aria-pressed','true');
    toast('Select a highlighted node · ⊕ to cancel');invalidate();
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
  function trackedNode(o,p){
    if(o?.kind!=='path'||o.deformFrame)return;
    const c=o.contours[p.ci];
    if(p.mid){
      for(const contour of o.contours){
        const n=contour.nodes.find(n=>n.mid===p.mid);
        if(n)return n;
      }
    }
    if(c?.closed===p.closed&&c.nodes.length===p.count)return c.nodes[p.ni];
  }
  // Prefer persistent nodes over drawing order, including across pasted poses.
  function targetIds(point,frame,pickLayer,sourceId){
    const ks=point.layer.kfs,start=C.kfIndexAt(point.layer,frame);
    const ids=new Map([[ks[start],point.id]]);
    for(const step of [-1,1]){
      let id=point.id;
      for(let i=start;ks[i+step];i+=step){
        const next=ks[i+step];
        const paths=next.objs.filter(o=>o.kind==='path'&&!o.deformFrame&&
          !(point.layer===pickLayer&&o.id===sourceId));
        const exact=paths.filter(o=>o.id===id||o.id===point.id);
        const matches=point.mid?paths.filter(o=>o.contours.some(c=>c.nodes.some(n=>n.mid===point.mid))):[];
        let found=matches.find(o=>o.id===id)||matches.find(o=>o.id===point.id)||
          (matches.length===1?matches[0]:exact.find(o=>o.id===id)||exact[0]);
        if(!found){
          const left=ks[Math.min(i,i+step)],right=ks[Math.max(i,i+step)];
          const pair=[...C.tweenPairs(left,right)].find(([a,b])=>(step>0?a:b).id===id);
          const compatible=paths.filter(o=>trackedNode(o,point)&&!ks[i].objs.some(prev=>prev.id===o.id));
          if(left.tween==='shape'&&compatible.length===1&&ks[i].objs.some(o=>o.id===id)&&
             (pair||step<0))
            found=compatible[0];
          else if(pair)found=compatible.find(o=>o===pair[step>0?1:0]);
        }
        if(!found)continue;
        id=found.id;
        ids.set(next,id);
      }
    }
    return ids;
  }
  // Sample a contour by arc length. Normalize translation and uniform scale.
  function profile(c){
    const ns=c.nodes, pts=[],at=[];
    let length=0,x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    function add(x,y){
      const last=pts.at(-1);
      if(last)length+=Math.hypot(x-last.x,y-last.y);
      pts.push({x,y,d:length});
      x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
    }
    for(let i=0;i<ns.length;i++){
      const a=ns[i],b=ns[(i+1)%ns.length];
      add(a.x,a.y);at.push(length);
      if((c.closed||i+1<ns.length)&&(a.ox||a.oy||b.ix||b.iy))
        for(let j=1;j<6;j++){
          const t=j/6,u=1-t;
          const coord=k=>u*u*(1+2*t)*a[k]+t*t*(1+2*u)*b[k]+3*u*t*(u*(a['o'+k]||0)+t*(b['i'+k]||0));
          add(coord('x'),coord('y'));
        }
    }
    if(!pts.length)return;
    if(c.closed)add(ns[0].x,ns[0].y);
    const size=Math.hypot(x1-x0,y1-y0);
    if(!(size>1e-8))return;
    const norm=n=>[(n.x-(x0+x1)/2)/size,(n.y-(y0+y1)/2)/size];
    function samples(i,dir){
      let j=1;
      return Array.from({length:16},(_,k)=>{
        const d=c.closed?(at[i]+length*(1+dir*k/16))%length:length*(dir>0?k:15-k)/15;
        if(pts[j-1].d>d)j=1;
        while(j<pts.length-1&&pts[j].d<d)j++;
        const a=pts[j-1],b=pts[j],t=(d-a.d)/(b.d-a.d||1);
        return norm({x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)});
      });
    }
    return {norm,samples,size};
  }
  function smartTracker(point,layer,source,frame){
    const ref=profile(point.contour),anchor=ref?.norm(point.contour.nodes[point.ni]);
    const shape=ref?.samples(point.ni,1);
    const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
    return (f,history)=>{
      if(f===frame)return {xy:point.xy};
      const paths=C.evalLayerObjs(point.layer,f).filter(o=>o.kind==='path'&&!o.deformFrame&&
        !(point.layer===layer&&o.id===source.id));
      const hits=[];
      if(point.mid)for(const o of paths)for(const c of o.contours)
        for(const n of c.nodes)if(n.mid===point.mid)hits.push({o,n});
      const exact=hits.find(h=>h.o.id===point.id)||(hits.length===1&&hits[0]);
      if(exact)return {xy:mapply(matOf(exact.o.t),exact.n.x,exact.n.y)};
      if(!ref)return;
      const [last,prev]=history;
      const predicted=last.xy.map((v,i)=>prev?v+(v-prev.xy[i])*Math.min(2,(f-last.f)/(last.f-prev.f)):v);
      const candidates=[];
      for(const o of paths)for(const c of o.contours){
        if(!!c.closed!==!!point.closed)continue;
        const p=profile(c);
        if(!p)continue;
        let ni=-1,near=Infinity;
        c.nodes.forEach((n,i)=>{
          const d=distance(anchor,p.norm(n));
          if(d<near){ni=i;near=d;}
        });
        if(near>.28)continue;
        const error=dir=>p.samples(ni,dir).reduce((sum,v,i)=>sum+distance(v,shape[i]),0)/16;
        const diff=Math.min(error(1),error(-1));
        if(diff>.24)continue;
        const n=c.nodes[ni],xy=mapply(matOf(o.t),n.x,n.y);
        const score=diff+.55*near+.1*Math.min(2,Math.abs(Math.log(p.size/ref.size)))+
          .035*Math.min(3,distance(xy,predicted)/ref.size)-(o.id===point.id ? .12 : 0);
        candidates.push({xy,score,estimated:true});
      }
      candidates.sort((a,b)=>a.score-b.score);
      const [best,second]=candidates;
      if(best&&best.score<.39&&(!second||second.score-best.score>.025))return best;
    };
  }
  function dialog(state,point){
    const {layer,source,frame}=state,range=fselInfo();
    let ids,tracker;
    const cache=new Map();
    const useRange=range?.layers.includes(layer);
    const from=useRange?range.a:frame,to=useRange?range.b:S.doc.frames-1;
    const field=(id,value)=>'<input type="number" id="'+id+'" min="1" max="'+S.doc.frames+'" value="'+(value+1)+'">';
    const body=openModal('Attachment Point',
      '<label class="chk"><input type="checkbox" id="attachStatic" '+(!state.points.length?'checked disabled':'')+'> Static (no nodes)</label>'+
      '<p class="hint" id="attachHint"></p>'+
      '<div class="grid2" id="attachRange"><label>From '+field('attachFrom',from)+'</label><label>To '+field('attachTo',to)+'</label></div>'+
      '<div id="attachTracking"><label class="chk"><input type="checkbox" checked id="attachOffset"> Keep offset</label>'+
      '<p class="hint">Off snaps the pivot directly to the node.</p>'+
      '<label class="chk"><input type="checkbox" checked id="attachSmart"> Smart tracking</label>'+
      '<p class="hint">Match contours when node IDs change. Ambiguous matches are skipped.</p></div>'+
      '<p class="hint">Only existing keys on the selected object’s layer are updated. Positions stay editable.</p><p id="attachCount" role="status"></p>',
      [{label:'Cancel'},{label:'Apply',primary:true,keep:true,fn:()=>plan(true)}]);
    const fixed=$('#attachStatic'),action=$('#mFoot .primary');
    const start=$('#attachFrom');
    let nodeStart=from+1,staticStart=useRange?from+1:1;
    if(fixed.checked)start.value=staticStart;
    fixed.addEventListener('change',()=>{
      if(fixed.checked){nodeStart=start.value;start.value=staticStart;}
      else {staticStart=start.value;start.value=nodeStart;}
      plan(false);
    });
    function plan(apply){
      const waiting=!fixed.checked&&!point;
      $('#attachRange').hidden=waiting;
      $('#attachRange').style.display=waiting?'none':'';
      $('#attachTracking').hidden=fixed.checked||waiting;
      action.textContent=waiting?'Choose node':'Apply';
      $('#attachHint').textContent=fixed.checked?'Copy this pose in place across existing keys. The original stays in place.':
        waiting?'Choose a vector node to follow, or check Static to use the same pose without a node.':'The pivot follows the selected node.';
      if(waiting){
        action.disabled=false;$('#attachCount').textContent='';
        if(apply)choosePoint(state);
        return;
      }
      const a=$('#attachFrom').valueAsNumber-1,b=$('#attachTo').valueAsNumber-1;
      if(fixed.checked){
        const validRange=Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&a<=b&&b<S.doc.frames;
        const targets=validRange?layer.kfs.filter(k=>k.f>=a&&k.f<=b&&k.f!==frame).map(k=>({k,index:k.objs.findIndex(o=>o.id===source.id)})):[];
        const existing=targets.filter(t=>t.index>=0);
        const blocked=existing.some(({k,index})=>bound(k.objs[index])||k.objs[index].kind!==source.kind);
        const status=$('#attachCount');
        status.style.color=blocked||existing.length?'#d67921':'';
        status.textContent=!validRange?'Check the frame range.':blocked?'Range contains incompatible bindings.':
          targets.length+' other keys · '+(targets.length-existing.length)+' new copies'+(existing.length?' · Replace '+existing.length+' existing poses of this object':'');
        action.disabled=blocked||!targets.length;
        if(!apply||action.disabled)return;
        pushUndo();
        for(const {k,index} of targets){
          const copy=clone(source);
          if(index<0)k.objs.push(copy);else k.objs[index]=copy;
        }
        closeModal();commit();toast('Static pose applied to '+targets.length+' other keys.');
        return;
      }
      const changes=[];
      const skipped=[];let estimated=0;
      const offset=pivot(source).map((v,i)=>$('#attachOffset').checked?v-point.xy[i]:0);
      if(Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&a<=b&&b<S.doc.frames){
        const smart=$('#attachSmart').checked;
        const keys=layer.kfs.filter(k=>k.f>=a&&k.f<=b);
        const history=[{f:frame,xy:point.xy}];
        for(const k of [...keys.filter(k=>k.f>=frame),...keys.filter(k=>k.f<frame).reverse()]){
          if(k.f<frame&&history[0].f>frame)history.splice(0,history.length,{f:frame,xy:point.xy});
          let match;
          if(smart){
            tracker??=smartTracker(point,layer,source,frame);
            const key=[k.f,...history.map(h=>h.f)].join('/');
            if(!cache.has(key))cache.set(key,tracker(k.f,history));
            match=cache.get(key);
            if(match&&k.f!==frame){
              history.unshift({f:k.f,xy:match.xy});history.length=Math.min(2,history.length);
            }
          }else{
            ids??=targetIds(point,frame,layer,source.id);
            const id=ids.get(C.kfFor(point.layer,k.f));
            const target=id&&C.evalLayerObjs(point.layer,k.f).find(o=>o.id===id);
            const node=trackedNode(target,point);
            if(node)match={xy:mapply(matOf(target.t),node.x,node.y)};
          }
          const old=k.objs.find(o=>o.id===source.id);
          if(!match||(old&&(bound(old)||old.kind!==source.kind))){skipped.push(k.f+1);continue;}
          if(match.estimated)estimated++;
          const {xy}=match;
          const obj=old||source,origin=pivot(obj);
          changes.push({k,old,x:obj.t.x+xy[0]+offset[0]-origin[0],y:obj.t.y+xy[1]+offset[1]-origin[1]});
        }
      }
      const status=$('#attachCount');
      status.style.color=skipped.length?'#d67921':'';
      status.textContent=changes.length+' keys'+(estimated?' · '+estimated+' contour matches':'')+
        (skipped.length?' · Skipped frames '+skipped.slice(0,10).join(', ')+(skipped.length>10?'…':''):'');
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
    for(const input of body.querySelectorAll('input'))if(input!==fixed)input.addEventListener('input',()=>plan(false));
    plan(false);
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
