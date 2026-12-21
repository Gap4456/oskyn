const fs=require('node:fs'),assert=require('node:assert/strict'),{chromium}=require('playwright');
const {execFileSync}=require('node:child_process');
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.CHROMIUM_PATH||'/usr/bin/chromium',args:['--no-sandbox']});
 try{
  const p=await browser.newPage();p.setDefaultTimeout(4000);
  p.on('pageerror',e=>console.log(e.message));p.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,200))});
  const html=fs.readFileSync(__dirname+'/../../oskyn.html','utf8'),i=html.lastIndexOf('\n})();');
  await p.setContent(html.slice(0,i)+'\nwindow.M={C,S,loadDoc,openExport,startExport};saveFile=(name,data)=>{window.saved=data};'+html.slice(i));
  await p.evaluate(()=>{
    const {C}=M,d=C.mkDoc();Object.assign(d,{w:120,h:80,frames:10,fps:10});
    const clip=sym=>({id:sym,kind:'clip',sym,mc:true,mode:'loop',first:0,pv:[0,0],op:1,t:C.newT()});
    const flame=C.mkLayer('Flame'),wax=C.mkLayer('Wax');
    for(let i=0;i<10;i++){
      const rect=(y,fill)=>C.mkPath([C.rectContour(8,10)],{fill},{x:10+i*10,y});
      flame.kfs[i]=C.mkKf(i,[rect(20,'#ff0000')]);
      wax.kfs[i]=C.mkKf(i,[rect(60,'#0000ff'),clip('Flame')]);
    }
    wax.kfs[2].script='this.stop();';
    d.lib={Wax:{frames:10,layers:[wax]},Flame:{frames:10,layers:[flame]}};
    d.layers[0].kfs[0].objs=[clip('Wax')];M.loadDoc(d);
  });
  const formats=[['gif',true],['gif',false],['vid',true]];
  if(await p.evaluate(()=>MediaRecorder.isTypeSupported('video/mp4')))formats.push(['vid',true,'mp4']);
  for(const [fmt,on,type] of formats){
    await p.evaluate(fmt=>{window.saved=null;M.openExport(fmt)},fmt);
    if(type)await p.selectOption('[data-s="vid.format"]',type);
    assert.equal(await p.locator('[data-s="'+fmt+'.scripts"]').count(),0);
    await p.evaluate(on=>{M.S.doc.lib.Wax.layers[0].kfs[2].script=on?'this.stop()':'this.stop(); this.play();'},on);
    const bytes=await p.evaluate(async()=>{
      await M.startExport();
      if(!window.saved)throw Error(document.querySelector('#mBody').textContent);
      return Array.from(new Uint8Array(await saved.arrayBuffer()));
    });
    const rgb=execFileSync('ffmpeg',['-v','error','-i','pipe:0','-vsync','0','-f','rawvideo','-pix_fmt','rgb24','pipe:1'],{input:Buffer.from(bytes)});
    const frames=rgb.length/(120*80*3);
    const center=(i,y,c)=>{
      const xs=[];
      for(let x=0;x<120;x++){
        const j=((i*80+y)*120+x)*3;
        if(rgb[j+c]>160&&rgb[j+1]<100)xs.push(x);
      }
      return Math.round(xs.reduce((a,b)=>a+b,0)/xs.length);
    };
    const poses=Array.from({length:frames},(_,i)=>[center(i,60,2),center(i,20,0)]);
    console.log(type||fmt,on,poses.at(-1));
    assert(frames>=5);assert(poses.at(-1)[1]>70);
    assert(on?Math.abs(poses.at(-1)[0]-30)<3:poses.at(-1)[0]>70);
  }
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
