const { chromium } = require('playwright');
const path = require('path');
const E = require('./engine.js');
const { LEVELS } = require('./levels.js');
const par = require('./par.json');

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport:{width:1180,height:860}, deviceScaleFactor:2 });
  const errs = [];
  p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  p.on('pageerror', e => errs.push('PAGEERROR: '+e.message));
  await p.goto('file://' + path.join(__dirname,'index.html'));
  await p.waitForTimeout(600);

  const byName = {}; par.forEach(r => { if (r) byName[r.name] = r.units; });

  // Play every level using the verified solution, through real clicks.
  for (let i=0;i<LEVELS.length;i++){
    const lvl = LEVELS[i];
    await p.evaluate(n => { document.querySelectorAll('#levels .lv')[n].click(); }, i);
    await p.waitForTimeout(260);
    const g = await p.evaluate(() => {
      const c = document.getElementById('cv'), r = c.getBoundingClientRect();
      return { left:r.left, top:r.top, w:r.width };
    });
    const grid = E.parseMap(lvl.map);
    const PAD = 10, tile = (g.w - PAD*2) / grid.w;
    const sol = byName[lvl.name];
    for (const u of sol){
      await p.evaluate(t => {
        const ev = new KeyboardEvent('keydown',{key:t});
        dispatchEvent(ev);
      }, u.type==='beacon'?'1':u.type==='directional'?'2':'3');
      const cxp = g.left + PAD + tile*(u.x+0.5), cyp = g.top + PAD + tile*(u.y+0.5);
      await p.mouse.click(cxp, cyp);
      if (u.type==='directional') for (let k=0;k<(u.dir||0);k++) await p.mouse.click(cxp, cyp);
      await p.waitForTimeout(90);
    }
    await p.waitForTimeout(320);
    const r = await p.evaluate(() => ({
      zones: document.getElementById('zones').textContent,
      credits: document.getElementById('credits').textContent,
      won: document.getElementById('win').classList.contains('show'),
    }));
    console.log(String(i+1).padStart(2)+'. '+lvl.name.padEnd(15)+' zones '+r.zones.padEnd(7)+' credits '+r.credits.padEnd(8)+(r.won?'SOLVED':'*** NOT SOLVED ***'));
    if (r.won) await p.evaluate(()=>document.getElementById('win').classList.remove('show'));
  }

  // visual spot-checks mid-puzzle
  await p.evaluate(() => document.querySelectorAll('#levels .lv')[5].click()); // Dead Zone (repeater)
  await p.waitForTimeout(250);
  const g6 = await p.evaluate(() => { const r=document.getElementById('cv').getBoundingClientRect(); return {left:r.left,top:r.top,w:r.width}; });
  const grid6 = E.parseMap(LEVELS[5].map), t6 = (g6.w-20)/grid6.w;
  for (const u of byName['Dead Zone']){
    await p.evaluate(t => dispatchEvent(new KeyboardEvent('keydown',{key:t})), u.type==='beacon'?'1':u.type==='directional'?'2':'3');
    const cxp=g6.left+10+t6*(u.x+.5), cyp=g6.top+10+t6*(u.y+.5);
    await p.mouse.click(cxp,cyp);
    if (u.type==='directional') for(let k=0;k<(u.dir||0);k++) await p.mouse.click(cxp,cyp);
    await p.waitForTimeout(80);
  }
  await p.evaluate(()=>document.getElementById('win').classList.remove('show'));
  await p.waitForTimeout(300);
  await p.screenshot({ path:'shot-04-deadzone.png' });

  console.log(errs.length ? 'CONSOLE ERRORS:\n'+errs.join('\n') : 'no console errors');
  await b.close();
})();
