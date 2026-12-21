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
  // Keep the full transform and ancestry without touching project objects.
  function attachmentPaths(objects,exclude){
    const paths=[];
    function visit(o,parent,chain,index,root=o){
      if(o.deformFrame)return;
      const id=o.id??index;
      if(o.kind==='group'){
        const m=parent?mmul(parent,matOf(o.t)):matOf(o.t);
        const next=chain.concat(id);
        o.children.forEach((child,i)=>visit(child,m,next,i,root));
      }else if(o.kind==='path'){
        if(o.skin)o={...o,contours:C.attachmentContours(o)};
        paths.push(parent?{...o,id:JSON.stringify(chain.concat(id)),_attachmentIds:chain.concat(id),_attachmentRoot:root,_attachmentMatrix:mmul(parent,matOf(o.t))}:o);
      }
    }
    objects.forEach((o,i)=>{if(o.id!==exclude)visit(o,null,[],i);});
    return paths;
  }
  const pathMatrix=o=>o._attachmentMatrix||matOf(o.t);
  const centerOf=o=>pivot(o._attachmentRoot||o);
  function begin(){
    if(pick)return cancel();
    const sel=singleSel(),layer=sel&&getLayer(sel.lid);
    if(!layer||layer.locked||!layer.visible||REC.armed||S.playing)
      return toast('Select one object or group on an unlocked layer.');
    const source=C.kfAt(layer,S.frame)?.objs.find(o=>o.id===sel.id);
    if(!source)return toast('Start on an existing keyframe of the selected object.');
    if(bound(source)&&!source.skin)return toast('Select an object without a bone binding.');
    const points=[];
    for(const l of layers().slice().reverse())if(l.visible){
      const visible=C.evalLayerObjs(l,S.frame).filter(o=>!editorObjectHidden(l.id,o.id));
      for(const o of attachmentPaths(visible,l===layer?source.id:null).reverse()){
        const m=pathMatrix(o),center=centerOf(o);
        o.contours.forEach((c,ci)=>c.nodes.forEach((n,ni)=>{
          points.push({type:o.skin?'Soft Body':o.skel?'Bone':'Path',ids:o._attachmentIds||[o.id],center,layer:l,id:o.id,ci,ni,contour:c,mid:n.mid,count:c.nodes.length,closed:c.closed,xy:mapply(m,n.x,n.y)});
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
        const paths=attachmentPaths(next.objs,point.layer===pickLayer?sourceId:null);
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
      if(f===frame)return {xy:point.xy,center:point.center};
      const paths=attachmentPaths(C.evalLayerObjs(point.layer,f),point.layer===layer?source.id:null);
      const hits=[];
      if(point.mid)for(const o of paths)for(const c of o.contours)
        for(const n of c.nodes)if(n.mid===point.mid)hits.push({o,n});
      const exact=hits.find(h=>h.o.id===point.id)||(hits.length===1&&hits[0]);
      if(exact)return {center:centerOf(exact.o),xy:mapply(pathMatrix(exact.o),exact.n.x,exact.n.y)};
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
        const n=c.nodes[ni],xy=mapply(pathMatrix(o),n.x,n.y);
        const score=diff+.55*near+.1*Math.min(2,Math.abs(Math.log(p.size/ref.size)))+
          .035*Math.min(3,distance(xy,predicted)/ref.size)-(o.id===point.id ? .12 : 0);
        candidates.push({center:centerOf(o),xy,score,estimated:true});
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
    const cross=point&&point.layer!==layer;
    const end=(layer.kfs.find(k=>k.f>frame)?.f??S.doc.frames)-1;
    const autoFollow=point&&(cross||point.type!=='Path')&&end>=to&&end>frame;
    const body=openModal('Attachment Point',
      '<label class="chk"><input type="checkbox" id="attachStatic" '+(!state.points.length?'checked disabled':'')+'> Static (no nodes)</label>'+
      '<p class="hint" id="attachHint"></p>'+
      '<div class="grid2" id="attachRange"><label>From '+field('attachFrom',from)+'</label><label>To '+field('attachTo',to)+'</label></div>'+
      '<div id="attachTracking"><label class="chk"><input type="checkbox" checked id="attachOffset"> Keep offset</label>'+
      '<p class="hint">Off snaps the pivot directly to the node.</p>'+
      (point?'<p id="attachTarget" class="hint"></p><label class="chk"><input type="checkbox" id="attachFollow" '+(autoFollow?'checked':'')+'> Follow node every frame</label>':'')+
      '<label class="chk"><input type="checkbox" id="attachOrbit"> Orbit around target pivot</label>'+
      '<div id="orbitControls" hidden><label class="chk"><input type="checkbox" id="orbitSpin"> Rotate object with orbit</label>'+
      '<label>Extra rotation <output id="orbitDegrees"></output><input type="range" style="width:100%" min="-720" max="720" step="5" value="0" id="orbitAngle"></label>'+
      '<p class="hint" id="orbitInfo"></p></div>'+
      '<label class="chk"><input type="checkbox" checked id="attachSmart"> Smart tracking</label>'+
      '<p class="hint">Match contours when node IDs change. Ambiguous matches are skipped.</p></div>'+
      '<p id="attachKeyHint" class="hint">Only existing keys on the selected object’s layer are updated. Positions stay editable.</p><p id="attachCount" role="status"></p>',
      [{label:'Cancel'},{label:'Apply',primary:true,keep:true,fn:()=>plan(true)}]);
    const fixed=$('#attachStatic'),action=$('#mFoot .primary');
    if(source.skin){
      fixed.disabled=true;
      if(!state.points.length){body.textContent='Select another visible shape or bone as a target.';action.disabled=true;return;}
      if(point){
        $('#attachFollow').checked=true;$('#attachFollow').disabled=true;
        $('#attachOrbit').disabled=true;
      }
    }
    const start=$('#attachFrom');
    const follow=$('#attachFollow');
    if(follow){
      $('#attachTarget').textContent='Target · '+point.layer.name+' · '+point.type+(cross?'':' · same layer');
      follow.oninput=()=>{if(follow.checked)$('#attachOrbit').checked=false;};
      $('#attachOrbit').oninput=()=>{if($('#attachOrbit').checked)follow.checked=false;};
    }
    if(source.followNode&&!point){
      const detach=document.createElement('button');
      detach.className='btn';detach.textContent='Detach from node';
      detach.onclick=()=>{pushUndo();delete source.followNode;closeModal();commit();};
      body.prepend(detach);
    }
    let nodeStart=from+1,staticStart=useRange?from+1:1;
    if(fixed.checked)start.value=staticStart;
    fixed.addEventListener('change',()=>{
      if(fixed.checked){nodeStart=start.value;start.value=staticStart;}
      else {staticStart=start.value;start.value=nodeStart;}
      plan(false);
    });
    function plan(apply){
      const waiting=!fixed.checked&&!point;
      const live=follow?.checked&&!fixed.checked;
      $('#attachKeyHint').hidden=!!live;
      $('#attachSmart').closest('label').hidden=!!live;
      $('#attachSmart').closest('label').nextElementSibling.hidden=!!live;
      $('#attachCount').style.color='';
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
          const copy=clone(source);delete copy.orbitTween;delete copy.followNode;
          if(index<0)k.objs.push(copy);else k.objs[index]=copy;
        }
        closeModal();commit();toast('Static pose applied to '+targets.length+' other keys.');
        return;
      }
      if(live){
        $('#orbitControls').hidden=true;
        $('#attachHint').textContent='Follow the target’s movement without rotating this object. No extra keys.';
        const lo=Math.max(a,frame),hi=Math.min(b,end);
        const valid=Number.isInteger(lo)&&Number.isInteger(hi)&&lo<=hi&&a>=0&&b<S.doc.frames;
        action.disabled=!valid;
        $('#attachCount').textContent=valid?'Follow frames '+(lo+1)+'–'+(hi+1)+' · Stops at the next key on this layer.':'Choose frames within this key.';
        if(!valid||!apply)return;
        const [x,y]=$('#attachOffset').checked?point.xy:pivot(source);
        pushUndo();
        source.followNode={layer:point.layer.id,ids:point.ids,ci:point.ci,ni:point.ni,mid:point.mid,count:point.count,x,y,from:lo,to:hi};
        closeModal();commit();return;
      }
      const changes=[];
      const skipped=[];let estimated=0;
      const orbit=$('#attachOrbit').checked,spin=$('#orbitSpin').checked;
      const extra=Number($('#orbitAngle').value);
      $('#orbitControls').hidden=!orbit;
      const startPos=$('#attachOffset').checked?pivot(source):point.xy;
      const vector=(xy,c)=>[xy[0]-c[0],xy[1]-c[1]];
      const angle=v=>Math.atan2(v[1],v[0]);
      const arm=vector(startPos,point.center),radius=Math.hypot(...arm);
      const base=vector(point.xy,point.center);
      const orbitId=orbit&&apply?uid():null;
      if(orbit){
        $('#attachHint').textContent='Follow the node direction around the shape or outer group pivot.';
        $('#orbitDegrees').textContent=extra+'°';
        $('#orbitInfo').textContent='Radius '+radius.toFixed(1)+' px · Use a tween for smooth motion. Positive angles turn clockwise.';
        if(Math.hypot(...base)<1e-6||radius<1e-6){
          $('#attachCount').textContent='Choose a node and starting position away from the target pivot.';
          action.disabled=true;return;
        }
      }
      const offset=pivot(source).map((v,i)=>$('#attachOffset').checked?v-point.xy[i]:0);
      if(Number.isInteger(a)&&Number.isInteger(b)&&a>=0&&a<=b&&b<S.doc.frames){
        const smart=$('#attachSmart').checked;
        const keys=layer.kfs.filter(k=>k.f>=a&&k.f<=b);
        const history=[{f:frame,xy:point.xy}];
        let lastDirection=angle(base),turn=0,backward=false;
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
            const target=id&&attachmentPaths(C.evalLayerObjs(point.layer,k.f),point.layer===layer?source.id:null).find(o=>o.id===id);
            const node=trackedNode(target,point);
            if(node)match={center:centerOf(target),xy:mapply(pathMatrix(target),node.x,node.y)};
          }
          const old=k.objs.find(o=>o.id===source.id);
          if(!match||(old&&(bound(old)||old.kind!==source.kind))){skipped.push(k.f+1);continue;}
          if(match.estimated)estimated++;
          if(orbit){
            if(!backward&&k.f<frame){lastDirection=angle(base);turn=0;backward=true;}
            const ray=vector(match.xy,match.center);
            if(Math.hypot(...ray)<1e-6){skipped.push(k.f+1);continue;}
            const direction=angle(ray),delta=direction-lastDirection;
            turn+=Math.atan2(Math.sin(delta),Math.cos(delta));
            lastDirection=direction;
            const span=keys.at(-1).f-keys[0].f;
            const phase=span?extra*Math.PI/180*(k.f-keys[0].f)/span:0;
            const theta=angle(arm)+turn+phase;
            const obj=old||source,r=spin?source.t.r+(turn+phase)*180/Math.PI:obj.t.r;
            const origin=mapply(matOf({...obj.t,r}),...getPivot(obj));
            const x=obj.t.x+match.center[0]+radius*Math.cos(theta)-origin[0];
            const y=obj.t.y+match.center[1]+radius*Math.sin(theta)-origin[1];
            changes.push({k,old,x,y,r,arc:{id:orbitId,radius,direction:angle(arm)+turn,phase,spin}});
            continue;
          }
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
      for(const {k,old,x,y,r,arc} of changes){
        const obj=old||clone(source);
        delete obj.followNode;obj.t.x=x;obj.t.y=y;
        if(arc){obj.t.r=r;obj.pivot=getPivot(obj);obj.orbitTween=arc;}
        else delete obj.orbitTween;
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
    // A touch can synthesize a click over the newly opened dialog.
    if(e.pointerType==='touch'){
      const clear=()=>{
        window.removeEventListener('click',guard,true);
        window.removeEventListener('pointerdown',clear,true);
      };
      const guard=ev=>{
        if(ev.isTrusted&&ev.detail&&Math.hypot(ev.clientX-e.clientX,ev.clientY-e.clientY)<16){
          ev.preventDefault();ev.stopImmediatePropagation();
        }
        clear();
      };
      window.addEventListener('click',guard,true);
      window.addEventListener('pointerdown',clear,true);
      setTimeout(clear,1000);
    }
    const state=pick;cancel();dialog(state,best);
  },true);
  // Match a single shape conservatively when copied keys have new IDs.
  function styleMatcher(source){
    const c=source.contours[0], ref=c&&profile(c);
    if(!ref)return ()=>null;
    const points=ref.samples(0,1);
    const mids=new Set(c.nodes.map(n=>n.mid).filter(Boolean));
    return objs=>{
      const hits=[];
      for(const o of objs){
        if(o.kind!=='path'||o.deformFrame||o.contours.length!==source.contours.length)continue;
        const t=o.contours[0];
        if(!!t.closed!==!!c.closed)continue;
        const p=profile(t);
        if(!p)continue;
        const shared=t.nodes.filter(n=>mids.has(n.mid)).length;
        let error=Infinity;
        for(const dir of [1,-1]){
          const samples=p.samples(0,dir);
          for(let offset=0;offset<(t.closed?16:1);offset++){
            let sum=0;
            points.forEach(([x,y],i)=>{
              const q=samples[(i+offset)%16];
              sum+=Math.hypot(x-q[0],y-q[1]);
            });
            error=Math.min(error,sum/16);
          }
        }
        const stable=shared>=2&&shared>=mids.size*.6;
        if(stable||error<.095)hits.push({o,score:stable?-1:error});
      }
      hits.sort((a,b)=>a.score-b.score);
      return hits.length>1&&hits[1].score-hits[0].score<.035?null:hits[0]?.o;
    };
  }

  $('#across').onclick=()=>{
    const sel=singleSel(), layer=sel&&layers().find(l=>l.id===sel.lid);
    if(!layer||layer.locked||S.playing||REC.live)return toast('Select one object on an unlocked layer and pause playback.');
    const src=sel.o, path=src.kind==='path', doc=S.doc, range=fselInfo();
    const [first,last]=range?.layers.includes(layer)?[range.a+1,range.b+1]:[1,doc.frames];
    const fields=[
      ...(path?[['fill','Fill'],['stroke','Stroke'],['sw','Stroke width',200,.1]]:[]),
      ['op','Opacity (%)',100,1],['blur','Blur',30,.5]
    ];
    const value=(o,key)=>key==='op'?(o.op??1)*100:key==='sw'?o.sw??2:o[key]??0;
    const frame=(id,n)=>'<input id="'+id+'" type="number" min="1" max="'+doc.frames+'" value="'+n+'" style="width:5em">';
    const body=openModal('∞  Edit across frames',
      '<div id="acForm" style="display:grid;gap:8px">'+
      '<div style="display:flex;justify-content:space-between"><label>From '+frame('acFrom',first)+'</label><label>To '+frame('acTo',last)+'</label></div>'+
      '<select aria-label="Apply mode" id="acMode"><option>Replace</option><option>Relative</option></select>'+
      fields.map(([k,label,max,step])=>'<div style="display:grid;grid-template-columns:1fr minmax(0,45%);align-items:center;gap:6px"><label><input type="checkbox" id="use_'+k+'"> '+label+'</label>'+
        '<input aria-label="'+label+'" style="width:100%;min-width:0;height:32px" id="ac_'+k+'" '+(max?'type="number" min="0" max="'+max+'" step="'+step+'"':'type="color"')+'></div>').join('')+
      '<div class="hint" id="acNote"></div>'+
      (path?'<label><input type="checkbox" id="acSmart"> Smart Match · compare contours</label>':'')+
      '<div id="acCount" role="status"></div>'+
      '<canvas id="acView" style="width:100%;height:130px;object-fit:contain;border-radius:5px;background:#888"></canvas>'+
      '<label style="display:flex;align-items:center;gap:8px"><output id="acLabel"></output><input aria-label="Preview frame" style="flex:1;min-width:0" id="acFrame" type="range" min="1" max="'+doc.frames+'" value="'+(S.frame+1)+'"></label></div>',
      [{label:'Cancel'},{label:'Apply',primary:true,keep:true,fn:()=>update(true)}]);
    const apply=$('#mFoot .primary'), cache=new Map();
    let match;
    for(const [k,,max] of fields){
      $('#ac_'+k).value=max?+value(src,k).toFixed(3):src[k]||S.style[k]||'#000000';
    }
    function update(commit){
      const a=+$('#acFrom').value,b=+$('#acTo').value,relative=$('#acMode').value==='Relative';
      const enabled=fields.filter(([k])=>$('#use_'+k).checked);
      const invalid=![a,b].every(Number.isInteger)||a<1||b>doc.frames||a>b;
      const bad=enabled.some(([k,,max])=>max&&(!$('#ac_'+k).value||Math.abs(+$('#ac_'+k).value)>max||(!relative&&+$('#ac_'+k).value<0)));
      const targets=new Map();
      let estimated=0,total=0;
      if(!invalid)for(const key of layer.kfs){
        if(key.f+1<a||key.f+1>b)continue;
        total++;
        let obj=key.objs.find(o=>o.id===sel.id&&o.kind===src.kind&&!o.deformFrame);
        if(!obj&&path&&$('#acSmart').checked){
          match??=styleMatcher(src);
          if(!cache.has(key))cache.set(key,match(key.objs));
          obj=cache.get(key);
          if(obj)estimated++;
        }
        if(!obj)continue;
        const patch={};
        if(!bad)for(const [k,,max] of enabled){
          const input=$('#ac_'+k).value;
          if(max){
            const n=Math.max(0,Math.min(max,+input+(relative?value(obj,k):0)));
            patch[k]=k==='op'?n/100:n;
          }else if(!relative){
            patch[k]=input;
            if(k==='fill'&&obj.grad){patch.kSavedGradient=obj.grad;patch.grad=null;}
          }else if(obj[k]&&src[k]&&!(k==='fill'&&(obj.grad||src.grad))){
            const base=C.hexToRgb(src[k]),goal=C.hexToRgb(input);
            patch[k]='#'+C.hexToRgb(obj[k]).map((n,i)=>Math.min(255,Math.max(0,n+goal[i]-base[i])).toString(16).padStart(2,'0')).join('');
          }
        }
        targets.set(key,{obj,patch});
      }
      const changes=[...targets.values()].filter(({obj,patch})=>Object.keys(patch).some(k=>patch[k]!==obj[k]));
      $('#acCount').textContent=invalid?'Check the frame range.':bad?'Check the numeric values.':
        targets.size+' / '+total+' keys matched · '+estimated+' smart · '+changes.length+' to change';
      apply.disabled=!changes.length||invalid||bad;
      if(commit){
        if(apply.disabled||doc!==S.doc||layer.locked)return;
        pushUndo();
        for(const {obj,patch} of changes)Object.assign(obj,patch);
        closeModal();refreshAll();toast('Updated '+changes.length+' keyframes.');
        return;
      }
      const preview={...layer,kfs:layer.kfs.map(key=>{
        const hit=targets.get(key);
        return hit?{...key,objs:key.objs.map(o=>o===hit.obj?{...o,...hit.patch}:o)}:key;
      })};
      const canvas=$('#acView'),f=+$('#acFrame').value-1;
      $('#acLabel').textContent='Frame '+(f+1);
      canvas.width=600;canvas.height=260;
      const ctx=canvas.getContext('2d'),z=Math.min(600/doc.w,260/doc.h);
      ctx.setTransform(z,0,0,z,(600-doc.w*z)/2,(260-doc.h*z)/2);
      ctx.fillStyle=doc.stageTransparent?checkerFill(ctx,z):doc.bg;
      ctx.fillRect(0,0,doc.w,doc.h);
      ctx.beginPath();ctx.rect(0,0,doc.w,doc.h);ctx.clip();
      try {
        C.drawUnits(ctx,C.evalDoc({...doc,layers:doc.layers.map(l=>l===layer?preview:l)},f),{});
      } finally { C.setSkeletonScope(doc.layers); }
    }
    function mode(){
      const rel=$('#acMode').value==='Relative';
      for(const [k,,max] of fields)if(max){
        const input=$('#ac_'+k);
        input.min=rel?-max:0;input.value=rel?0:+value(src,k).toFixed(3);
      }
      $('#acNote').textContent=rel?'Enter signed changes. Solid colours shift by the RGB difference from the selected frame.':'Check a property or edit its value. Fill replaces gradients with a solid colour.';
    }
    body.querySelector('#acForm').oninput=e=>{
      if(e.target.id==='acMode')mode();
      if(e.target.id.startsWith('ac_'))$('#use_'+e.target.id.slice(3)).checked=true;
      update(false);
    };
    mode();update(false);
  };
  return {draw};
})();
