const fs = require('fs'), assert = require('assert/strict'), { chromium } = require('playwright');
(async () => {
  const html = fs.readFileSync(require('path').join(__dirname, '../dist/oskyn.html'), 'utf8');
  const i = html.lastIndexOf('})();\n</script>');
  const browser = await chromium.launch({executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium', args:['--no-sandbox']});
  try {
    const page = await browser.newPage({viewport:{width:1400,height:930},deviceScaleFactor:1.5});
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(3000);
    await page.setContent(html.slice(0,i) + 'window.T={S,renderFrameCanvas,undo,redo,loadDoc,invalidate};' + html.slice(i));
    const point = () => page.evaluate(() => T.S.doc.spritePivot);
    const png = () => page.evaluate(() => T.renderFrameCanvas(0,1,{transparent:true}).toDataURL());
    await page.click('#tab-doc');
    const before = await png();
    await page.click('[value="edit"][name=spMode]');
    const xy = async (x,y) => page.evaluate(([x,y]) => {
      const r = document.querySelector('#stage').getBoundingClientRect(), v = T.S.view;
      return [r.left+v.px+x*v.z,r.top+v.py+y*v.z];
    },[x,y]);
    for (let k=0;k<9;k++) {
      await page.mouse.click(...await xy(k%3*320,Math.floor(k/3)*180));
      assert.deepEqual(await point(),{anchor:k});
    }
    await page.mouse.move(...await xy(640,360));
    await page.mouse.down();
    await page.mouse.move(...await xy(120,60),{steps:6});
    await page.mouse.up();
    assert.deepEqual(await point(),{x:120,y:60});
    assert.equal(before,await png());
    await page.evaluate(() => T.undo());
    assert.deepEqual(await point(),{anchor:8});
    await page.evaluate(() => T.redo());
    assert.deepEqual(await point(),{x:120,y:60});
    await page.click('[name=spMode][value=edit]');
    await page.keyboard.press('Shift+ArrowRight');
    assert.deepEqual(await point(),{x:130,y:60});
    await page.keyboard.press('Escape');
    assert(await page.isChecked('[name=spMode][value=visible]'));
    assert.equal(await page.locator('#spGuide').evaluate(e=>getComputedStyle(e).pointerEvents),'none');
    await page.click('[name=spMode][value=edit]');
    await page.fill('#spX','41.5');
    await page.keyboard.press('Tab');
    assert.deepEqual(await point(),{x:41.5,y:60});
    await page.click('#tab-obj');
    assert(await page.isChecked('[name=spMode][value=visible]'));
    await page.evaluate(() => T.loadDoc(JSON.parse(JSON.stringify(T.S.doc))));
    assert.deepEqual(await point(),{x:41.5,y:60});
    await page.click('#tab-doc');
    await page.click('[name=spMode][value=edit]');
    await page.click('#spMini');
    assert.deepEqual(await point(),{anchor:4});
    await page.click('#dSprite');
    await page.click('[data-side="64"]');
    await page.waitForFunction(()=>document.querySelector('#spX').value==='32');
    await page.evaluate(() => {T.S.frame=12; T.invalidate();});
    await page.click('#spPreview');
    assert.deepEqual(await point(),{anchor:4});
    assert.deepEqual(errors,[]);
    console.log('PASS sprite pivot');
  } finally { await browser.close(); }
})();
