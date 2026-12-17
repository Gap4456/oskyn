const fs = require('fs'), assert = require('assert/strict'), { chromium } = require('playwright');
(async () => {
  const html = fs.readFileSync(require('path').join(__dirname, '../dist/oskyn.html'), 'utf8');
  const i = html.lastIndexOf('})();\n</script>');
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args:['--no-sandbox']});
  try {
    const page = await browser.newPage();
    await page.setContent(html.slice(0,i) + 'window.T={S,openExport,startExport,XS:()=>XS,exportLimit}; saveFile=(name,data)=>window.out=data;' + html.slice(i));
    await page.getByText("Doc", {exact:true}).first().click();
    await page.click("#stageOn");
    await page.click("#dSprite");
    await page.click('[data-side="20"]');
    assert.equal(await page.inputValue("#dw"), "20");
    assert.equal(await page.evaluate(() => T.S.doc.stageTransparent), true);
    await page.click("#dOriginal");
    assert.equal(await page.inputValue("#dw"), "640");
    await page.evaluate(() => {
      Object.assign(T.S.doc, {w:64,h:64,frames:145});
      T.openExport('sheet');
    });
    for (const n of [2,4,8,1]) {
      const btn = page.locator('[data-sheet-scale="' + n + '"]');
      await btn.click({timeout:3000});
      assert.equal(await btn.getAttribute('aria-pressed'), 'true');
      assert.equal(await page.inputValue('#xw'), String(64*n));
      assert.equal(await page.inputValue('#xh'), String(64*n));
      assert.match(await page.innerText('#xInfo'), /MiB/);
      assert.equal(await page.evaluate(() => T.S.doc.w),64);
    }
    await page.keyboard.press('Escape');
    const pixels = await page.evaluate(async () => {
      Object.assign(T.S.doc, {w:64,h:48,frames:4,bg:'#112233'});
      T.openExport('sheet');
      const s = T.XS().sheet;
      Object.assign(s,{all:false,from:2,to:4,columns:2});
      const result = [];
      for (const transp of [s.transp,false]) {
        s.transp = transp;
        await T.startExport();
        const image = await createImageBitmap(window.out);
        const c = document.createElement('canvas'), ctx = c.getContext('2d');
        ctx.drawImage(image,0,0);
        result.push([image.width,image.height,...ctx.getImageData(65,1,1,1).data,ctx.getImageData(65,49,1,1).data[3]]);
      }
      T.S.doc.w = 5000;
      return [result, !!T.exportLimit('sheet',s)];
    });
    assert.deepEqual(pixels, [[[128,96,0,0,0,0,0],[128,96,17,34,51,255,0]],true]);
    assert.deepEqual(await page.evaluate(async () => {
      T.S.doc.w = 64;
      T.XS().sheet.scale = 400;
      await T.startExport();
      const img = await createImageBitmap(window.out);
      return [img.width,img.height];
    }), [512,384]);
    const png = Buffer.from(await page.evaluate(async () => {
      T.S.doc.spritePivot = {x: 22.5, y: 18.5};
      T.XS().sheet.scale = 200;
      await T.startExport();
      return Array.from(new Uint8Array(await window.out.arrayBuffer()));
    }));
    assert.equal(png.toString('ascii', 37, 41), 'tEXt');
    const end = 41 + png.readUInt32BE(33);
    const [key, json] = png.toString('ascii', 41, end).split('\0');
    assert.equal(key, 'Oskyn.SpritePivot');
    const meta = JSON.parse(json);
    assert.deepEqual(meta.pivot, {x:45,y:37});
    assert.deepEqual(meta.document.pivot, {x:22.5,y:18.5});
    assert.deepEqual(meta.frame, {width:128,height:96});
    assert.equal(meta.count, 3);
    console.log('PASS PNG sprite sheet');
  } finally { await browser.close(); }
})();
