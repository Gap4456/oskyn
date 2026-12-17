// Document-space metadata only. Never change object transforms or export pixels.
const spritePivot = (() => {
  const guide = $('#spGuide'), mini = $('#spMini'), preview = $('#spPreview');
  const fields = [$('#spX'), $('#spY')], modes = $$('#spPanel [name=spMode]');
  let mode = 'hidden', drag = null, project, lastDoc;
  const editing = () => mode === 'edit';
  function point() {
    const p = S.doc.spritePivot;
    if (p && Number.isFinite(p.x) && Number.isFinite(p.y)) return p;
    const i = Number.isInteger(p?.anchor) && p.anchor >= 0 && p.anchor <= 8 ? p.anchor : 4;
    return {x: i % 3 * S.doc.w / 2, y: Math.floor(i / 3) * S.doc.h / 2};
  }
  function changeMode(value) {
    drag = null;
    mode = value;
    for (const radio of modes) radio.checked = radio.value === mode;
    for (const el of [guide, mini]) el.classList.toggle('editing', editing());
    for (const input of fields) input.disabled = !editing();
    guide.hidden = mode === 'hidden';
    invalidate();
  }
  function write(p) {
    if (!editing() || S.tab !== 'doc' || S.edit.length) return;
    if (!drag?.saved) {
      pushUndo();
      if (drag) drag.saved = true;
    }
    S.doc.spritePivot = p;
    invalidate();
  }
  function geometry(el) {
    const {w,h} = S.doc;
    if (el === guide) return {x:S.view.px, y:S.view.py, z:S.view.z};
    const z = 84 / Math.max(w,h);
    return {x:54-w*z/2, y:54-h*z/2, z};
  }
  function draw(el) {
    const small = el === mini, {x,y,z} = geometry(el);
    const w = S.doc.w*z, h = S.doc.h*z, p = point();
    const ctx = el.getContext('2d');
    if (!small && (el.width !== stage.width || el.height !== stage.height)) {
      el.width = stage.width; el.height = stage.height;
    }
    ctx.resetTransform();
    ctx.clearRect(0,0,el.width,el.height);
    ctx.save();
    ctx.scale(small ? 2 : dpr, small ? 2 : dpr);
    ctx.translate(x,y);
    if (small && preview.checked) {
      ctx.save();
      ctx.beginPath(); ctx.rect(0,0,w,h); ctx.clip();
      ctx.scale(z,z);
      ctx.fillStyle = S.doc.stageTransparent ? checkerFill(ctx,z*2) : S.doc.bg;
      ctx.fillRect(0,0,S.doc.w,S.doc.h);
      drawFrameObjs(ctx,S.frame);
      ctx.restore();
    }
    if (small || editing()) {
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.strokeRect(0,0,w,h);
      ctx.strokeStyle = '#18172f'; ctx.lineWidth = 2; ctx.strokeRect(0,0,w,h);
      for (let i=0;i<9;i++) {
        ctx.beginPath(); ctx.arc(i%3*w/2,Math.floor(i/3)*h/2,small?4:5,0,Math.PI*2);
        ctx.fillStyle='#fff'; ctx.fill(); ctx.lineWidth=2.5; ctx.stroke();
      }
    }
    ctx.translate(p.x*z,p.y*z);
    const r = small ? 8 : 12;
    ctx.lineCap='round';
    ctx.beginPath();
    for (const angle of [0,Math.PI]) {
      ctx.moveTo(r*Math.cos(angle+.4),r*Math.sin(angle+.4));
      ctx.arc(0,0,r,angle+.4,angle+Math.PI-.4);
    }
    ctx.moveTo(-3,0); ctx.lineTo(3,0); ctx.moveTo(0,-3); ctx.lineTo(0,3);
    ctx.lineWidth=5; ctx.strokeStyle='white'; ctx.stroke();
    ctx.lineWidth=3; ctx.strokeStyle='#743bef'; ctx.stroke();
    ctx.restore();
  }
  function render() {
    if (!S.doc) return;
    if (project !== S.projects?.active || lastDoc !== S.doc || S.edit.length) {
      if (editing()) changeMode('visible');
      project = S.projects?.active; lastDoc = S.doc;
    }
    guide.hidden = mode === 'hidden' || !!S.edit.length;
    if (!guide.hidden) draw(guide);
    if (S.tab !== 'doc') return;
    modes[2].disabled = !!S.edit.length;
    const p = point();
    fields.forEach((f,i) => { if (document.activeElement !== f) f.value = i ? p.y : p.x; });
    draw(mini);
  }
  function place(e, snap) {
    const el = e.currentTarget, rect = el.getBoundingClientRect();
    const scale = el === mini ? 108 / rect.width : 1;
    const {x,y,z} = geometry(el);
    const dx = (e.clientX-rect.left)*scale-x, dy = (e.clientY-rect.top)*scale-y;
    const {w,h} = S.doc;
    const col = clamp(Math.round(2*dx/(w*z)),0,2), row = clamp(Math.round(2*dy/(h*z)),0,2);
    if (snap && Math.hypot(dx-col*w*z/2,dy-row*h*z/2) <= 8) write({anchor:3*row+col});
    else write({x:Math.round(dx/z),y:Math.round(dy/z)});
  }
  for (const el of [mini,guide]) {
    el.addEventListener('pointerdown', e => {
      if (!editing() || e.button !== 0 || drag) return;
      e.preventDefault();
      document.activeElement?.blur();
      el.setPointerCapture(e.pointerId);
      drag = {id:e.pointerId,x:e.clientX,y:e.clientY};
      place(e,true);
    });
    el.addEventListener('pointermove', e => {
      if (drag?.id !== e.pointerId) return;
      if (Math.hypot(e.clientX-drag.x,e.clientY-drag.y)>2) drag.moving = true;
      if (drag.moving) place(e,false);
    });
    for (const event of ['pointerup','pointercancel','lostpointercapture']) {
      el.addEventListener(event, e => { if (drag?.id === e.pointerId) drag=null; });
    }
  }
  guide.addEventListener('wheel', e => {
    e.preventDefault();
    stage.dispatchEvent(new WheelEvent('wheel',e));
  },{passive:false});
  modes.forEach(radio => radio.addEventListener('change', () => changeMode(radio.value)));
  preview.addEventListener('change', invalidate);
  fields.forEach((f,i) => f.addEventListener('change', () => {
    if (Number.isFinite(f.valueAsNumber)) write({...point(),[i?'y':'x']:f.valueAsNumber});
    else f.value = i ? point().y : point().x;
  }));
  window.addEventListener('keydown', e => {
    if (!editing() || $('#modalBg')?.classList.contains('on')) return;
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopImmediatePropagation(); changeMode('visible'); return;
    }
    if (e.target.closest?.('input:not([type=radio]),textarea,select,[contenteditable]') || e.ctrlKey || e.metaKey || e.altKey) return;
    const delta = {ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
    if (!delta) return;
    e.preventDefault(); e.stopImmediatePropagation();
    const p = point(), step = e.shiftKey ? 10 : 1;
    write({x:p.x+delta[0]*step,y:p.y+delta[1]*step});
  },true);
  return {point, render, tabChanged(id) {
    if (id !== 'doc' && editing()) changeMode('visible');
    if (id === 'doc') invalidate();
  }};
})();
