/* Site Survey — game shell: rendering, input, progression. Simulation lives in engine.js. */
(function(){
const { WALL, ZONE, NOPLACE, VOID, KIT, DIRS, BOOST_RADIUS, parseMap, isSolid, canPlace, hasLOS, survey, spend } = SS;

const COL = {
  bg:'#070b13', floor:'#111a2b', floorAlt:'#0e1726', wall:'#27344a', wallTop:'#3b4c6b',
  grid:'rgba(120,180,255,.07)', nop:'#1a1410', nopLine:'rgba(251,191,36,.13)',
  sig:'251,191,36', dark:'#f87171', live:'#34d399',
  beacon:'#34d399', directional:'#60a5fa', repeater:'#c084fc',
};
const TYPES = ['beacon','directional','repeater'];

let LV = 0, units = [], history = [], sel = 'beacon', hover = null, t0 = performance.now();
let progress = {}, muted = false, cv, cx, TILE = 40, grid = null, pad = 10;

/* ---------- persistence (per-browser convenience only; never load-bearing) ---------- */
function loadProgress(){ try { progress = JSON.parse(localStorage.getItem('sitesurvey.progress')||'{}') || {}; } catch(e){ progress = {}; } }
function saveProgress(){ try { localStorage.setItem('sitesurvey.progress', JSON.stringify(progress)); } catch(e){} }

/* ---------- audio ---------- */
let ac = null;
function beep(freq, dur, type, vol){
  if (muted) return;
  try {
    ac = ac || new (window.AudioContext||window.webkitAudioContext)();
    const o = ac.createOscillator(), g = ac.createGain();
    o.type = type||'sine'; o.frequency.value = freq;
    g.gain.setValueAtTime(0, ac.currentTime);
    g.gain.linearRampToValueAtTime(vol||.06, ac.currentTime+.01);
    g.gain.exponentialRampToValueAtTime(.0001, ac.currentTime+(dur||.12));
    o.connect(g); g.connect(ac.destination); o.start(); o.stop(ac.currentTime+(dur||.12)+.02);
  } catch(e){}
}
const sfxPlace = ()=> beep(620,.09,'triangle',.05);
const sfxLift  = ()=> beep(300,.08,'sine',.04);
const sfxNope  = ()=> beep(150,.14,'sawtooth',.035);
const sfxTurn  = ()=> beep(480,.05,'square',.025);
function sfxWin(){ [523,659,784,1046].forEach((f,i)=> setTimeout(()=>beep(f,.26,'triangle',.05), i*95)); }

/* ---------- level handling ---------- */
function level(){ return LEVELS[LV]; }
function budget(){ return BUDGETS[LV].budget; }
function par(){ return BUDGETS[LV].par; }

function loadLevel(i){
  LV = i; units = []; history = []; sel = 'beacon'; hover = null;
  grid = parseMap(level().map);
  sizeCanvas();
  syncUI();
  document.getElementById('win').classList.remove('show');
}
function sizeCanvas(){
  const maxW = Math.min(document.getElementById('stage').clientWidth || 940, 1040);
  TILE = Math.max(18, Math.min(44, Math.floor((maxW - pad*2) / grid.w)));
  const dpr = Math.min(window.devicePixelRatio||1, 2);
  cv.width = (grid.w*TILE + pad*2) * dpr;
  cv.height = (grid.h*TILE + pad*2) * dpr;
  cv.style.width = (grid.w*TILE + pad*2) + 'px';
  cv.style.height = (grid.h*TILE + pad*2) + 'px';
  cx.setTransform(dpr,0,0,dpr,0,0);
}

/* ---------- actions ---------- */
function push(){ history.push(JSON.parse(JSON.stringify(units))); if (history.length>60) history.shift(); }
function undo(){ if (!history.length) return sfxNope(); units = history.pop(); sfxLift(); syncUI(); }
function clearAll(){ if (!units.length) return; push(); units = []; sfxLift(); syncUI(); }

function unitAt(x,y){ return units.findIndex(u=>u.x===x&&u.y===y); }

function place(x,y){
  if (!canPlace(grid,x,y)) return sfxNope();
  const i = unitAt(x,y);
  if (i >= 0){
    if (units[i].type === 'directional'){ push(); units[i].dir = (units[i].dir+1)%4; sfxTurn(); syncUI(); }
    else sfxNope();
    return;
  }
  if (spend(units) + KIT[sel].cost > budget()) return sfxNope();
  push(); units.push({type:sel, x, y, dir:0}); sfxPlace(); syncUI();
}
function remove(x,y){
  const i = unitAt(x,y);
  if (i < 0) return;
  push(); units.splice(i,1); sfxLift(); syncUI();
}

function starsFor(cost){ return cost === par() ? 3 : cost <= par()+2 ? 2 : 1; }

function syncUI(){
  const s = survey(grid, units), cost = spend(units);
  document.getElementById('credits').textContent = cost + ' / ' + budget();
  document.getElementById('credits').className = cost > budget() ? 'val over' : 'val';
  document.getElementById('zones').textContent = (s.zones.length - s.missing.length) + ' / ' + s.zones.length;
  document.getElementById('parval').textContent = par();
  TYPES.forEach(t=>{
    const el = document.getElementById('kit-'+t);
    el.classList.toggle('on', sel===t);
    el.classList.toggle('broke', cost + KIT[t].cost > budget());
  });
  if (s.complete && !document.getElementById('win').classList.contains('show')) finish(cost);
}

function finish(cost){
  const st = starsFor(cost), name = level().name;
  progress[name] = Math.max(progress[name]||0, st);
  saveProgress(); sfxWin();
  document.getElementById('win-title').textContent = name + ' surveyed';
  document.getElementById('win-sub').textContent =
    st === 3 ? 'Optimal layout — ' + cost + ' credits, matching par.'
             : 'Complete on ' + cost + ' credits. Par is ' + par() + '.';
  document.getElementById('win-stars').innerHTML = [0,1,2].map(i=>
    '<span class="' + (i<st?'s on':'s') + '">&#9733;</span>').join('');
  const nextBtn = document.getElementById('win-next');
  nextBtn.style.display = LV < LEVELS.length-1 ? '' : 'none';
  document.getElementById('win').classList.add('show');
  buildLevelList();
}

/* ---------- drawing ---------- */
function draw(){
  const now = performance.now(), T = (now - t0)/1000;
  const s = survey(grid, units);
  cx.clearRect(0,0,cv.width,cv.height);
  cx.fillStyle = COL.bg; cx.fillRect(0,0,cv.width,cv.height);

  // ground
  for (let y=0;y<grid.h;y++) for (let x=0;x<grid.w;x++){
    const tl = grid.tiles[y][x]; if (tl===VOID) continue;
    const px = pad+x*TILE, py = pad+y*TILE;
    if (tl===WALL) continue;
    cx.fillStyle = (x+y)%2 ? COL.floor : COL.floorAlt;
    cx.fillRect(px,py,TILE,TILE);
    if (tl===NOPLACE){
      cx.fillStyle = COL.nop; cx.fillRect(px,py,TILE,TILE);
      cx.strokeStyle = COL.nopLine; cx.lineWidth = 1; cx.beginPath();
      for (let k=-TILE;k<TILE;k+=6){ cx.moveTo(px+k,py+TILE); cx.lineTo(px+k+TILE,py); }
      cx.save(); cx.rect(px,py,TILE,TILE); cx.clip(); cx.stroke(); cx.restore();
    }
  }

  // signal field
  for (let y=0;y<grid.h;y++) for (let x=0;x<grid.w;x++){
    const v = s.signal[y][x]; if (v<=0) continue;
    const a = Math.min(.60, .13 + v*.075) * (0.92 + 0.08*Math.sin(T*2 + (x+y)*.35));
    cx.fillStyle = 'rgba('+COL.sig+','+a.toFixed(3)+')';
    cx.fillRect(pad+x*TILE, pad+y*TILE, TILE, TILE);
  }

  // grid lines
  cx.strokeStyle = COL.grid; cx.lineWidth = 1; cx.beginPath();
  for (let x=0;x<=grid.w;x++){ cx.moveTo(pad+x*TILE+.5,pad); cx.lineTo(pad+x*TILE+.5,pad+grid.h*TILE); }
  for (let y=0;y<=grid.h;y++){ cx.moveTo(pad,pad+y*TILE+.5); cx.lineTo(pad+grid.w*TILE,pad+y*TILE+.5); }
  cx.stroke();

  // walls
  for (let y=0;y<grid.h;y++) for (let x=0;x<grid.w;x++){
    if (grid.tiles[y][x]!==WALL) continue;
    const px = pad+x*TILE, py = pad+y*TILE;
    cx.fillStyle = COL.wall; cx.fillRect(px,py,TILE,TILE);
    cx.fillStyle = COL.wallTop; cx.fillRect(px,py,TILE,3);
  }

  // hover preview of what the selected unit would reach
  if (hover && canPlace(grid,hover.x,hover.y) && unitAt(hover.x,hover.y)<0
      && spend(units)+KIT[sel].cost <= budget()){
    const ghost = units.concat([{type:sel,x:hover.x,y:hover.y,dir:(unitAt(hover.x,hover.y)>=0?0:0)}]);
    const gs = survey(grid, ghost);
    cx.save(); cx.globalAlpha = .5;
    for (let y=0;y<grid.h;y++) for (let x=0;x<grid.w;x++){
      if (gs.signal[y][x]>0 && s.signal[y][x]<=0){
        cx.fillStyle = 'rgba('+COL.sig+',.30)';
        cx.fillRect(pad+x*TILE,pad+y*TILE,TILE,TILE);
      }
    }
    cx.restore();
    cx.strokeStyle = 'rgba(251,191,36,.6)'; cx.lineWidth=2;
    cx.strokeRect(pad+hover.x*TILE+1, pad+hover.y*TILE+1, TILE-2, TILE-2);
  }

  // links: repeater help (cyan) and jamming (red)
  units.forEach((u,i)=>{
    units.forEach((o,j)=>{
      if (j<=i) return;
      const ax = pad+u.x*TILE+TILE/2, ay = pad+u.y*TILE+TILE/2;
      const bx = pad+o.x*TILE+TILE/2, by = pad+o.y*TILE+TILE/2;
      const cheb = Math.max(Math.abs(o.x-u.x), Math.abs(o.y-u.y));
      if (cheb === 1){
        cx.strokeStyle = 'rgba(248,113,113,.85)'; cx.lineWidth = 2; cx.setLineDash([3,3]);
        cx.beginPath(); cx.moveTo(ax,ay); cx.lineTo(bx,by); cx.stroke(); cx.setLineDash([]);
        return;
      }
      const boosts = (KIT[u.type].boost>0) !== (KIT[o.type].boost>0);
      if (boosts && Math.hypot(o.x-u.x,o.y-u.y) <= BOOST_RADIUS && hasLOS(grid,u.x,u.y,o.x,o.y)){
        cx.strokeStyle = 'rgba(192,132,252,.5)'; cx.lineWidth = 1.5; cx.setLineDash([2,4]);
        cx.beginPath(); cx.moveTo(ax,ay); cx.lineTo(bx,by); cx.stroke(); cx.setLineDash([]);
      }
    });
  });

  // zones
  for (const [x,y] of s.zones){
    const cxp = pad+x*TILE+TILE/2, cyp = pad+y*TILE+TILE/2;
    const live = s.signal[y][x] > 0;
    cx.strokeStyle = live ? COL.live : COL.dark; cx.lineWidth = 2.5;
    cx.beginPath(); cx.arc(cxp,cyp,TILE*0.3,0,7); cx.stroke();
    if (live){
      cx.fillStyle = 'rgba(52,211,153,.25)'; cx.beginPath(); cx.arc(cxp,cyp,TILE*0.3,0,7); cx.fill();
      cx.strokeStyle = COL.live; cx.lineWidth = 2.5; cx.beginPath();
      cx.moveTo(cxp-TILE*.13, cyp); cx.lineTo(cxp-TILE*.03, cyp+TILE*.11); cx.lineTo(cxp+TILE*.14, cyp-TILE*.12);
      cx.stroke();
    } else {
      const p = .5+.5*Math.sin(T*3.2);
      cx.strokeStyle = 'rgba(248,113,113,'+(0.25+0.4*p).toFixed(2)+')'; cx.lineWidth = 2;
      cx.beginPath(); cx.arc(cxp,cyp,TILE*0.3+3+p*3,0,7); cx.stroke();
    }
  }

  // units
  units.forEach((u,i)=>{
    const px = pad+u.x*TILE+TILE/2, py = pad+u.y*TILE+TILE/2, r = TILE*0.3;
    const c = COL[u.type], jam = s.ranges[i].jammed;
    if (!jam){
      const g = cx.createRadialGradient(px,py,0,px,py,TILE*0.95);
      g.addColorStop(0, c+'3a'); g.addColorStop(1, c+'00');
      cx.fillStyle = g; cx.beginPath(); cx.arc(px,py,TILE*0.95,0,7); cx.fill();
    }
    cx.save(); cx.translate(px,py);
    cx.shadowColor = c; cx.shadowBlur = jam ? 0 : 16;
    cx.fillStyle = c; cx.strokeStyle = '#06101d'; cx.lineWidth = 2;
    if (u.type==='beacon'){ cx.beginPath(); cx.arc(0,0,r,0,7); cx.fill(); cx.stroke(); }
    else if (u.type==='repeater'){ cx.beginPath(); cx.moveTo(0,-r); cx.lineTo(r,0); cx.lineTo(0,r); cx.lineTo(-r,0); cx.closePath(); cx.fill(); cx.stroke(); }
    else {
      const a = Math.atan2(DIRS[u.dir][1], DIRS[u.dir][0]); cx.rotate(a);
      cx.beginPath(); cx.moveTo(r,0); cx.lineTo(-r*.75,-r*.8); cx.lineTo(-r*.35,0); cx.lineTo(-r*.75,r*.8); cx.closePath();
      cx.fill(); cx.stroke();
    }
    cx.restore();
    if (jam){
      cx.fillStyle = COL.dark; cx.font = 'bold '+Math.max(10,TILE*.3)+'px ui-sans-serif,system-ui,sans-serif';
      cx.textAlign='center'; cx.fillText('!', px, py-r-3);
    }
  });

  requestAnimationFrame(draw);
}

/* ---------- input ---------- */
function tileFromEvent(e){
  const r = cv.getBoundingClientRect();
  const x = Math.floor((e.clientX - r.left - pad) / TILE);
  const y = Math.floor((e.clientY - r.top - pad) / TILE);
  return (x>=0&&y>=0&&x<grid.w&&y<grid.h) ? {x,y} : null;
}

/* ---------- chrome ---------- */
function buildLevelList(){
  const host = document.getElementById('levels'); host.innerHTML = '';
  LEVELS.forEach((l,i)=>{
    const st = progress[l.name]||0;
    const b = document.createElement('button');
    b.className = 'lv' + (i===LV?' cur':'') + (st?' done':'');
    b.innerHTML = '<span class="n">'+(i+1)+'</span><span class="t">'+l.name+'</span>'
      + '<span class="st">'+[0,1,2].map(k=>'<i class="'+(k<st?'on':'')+'">&#9733;</i>').join('')+'</span>';
    b.onclick = ()=> loadLevel(i);
    host.appendChild(b);
  });
}
function buildKit(){
  const host = document.getElementById('kit'); host.innerHTML = '';
  TYPES.forEach(t=>{
    const k = KIT[t];
    const b = document.createElement('button');
    b.id = 'kit-'+t; b.className = 'tool';
    b.innerHTML = '<span class="dot" style="background:'+COL[t]+'"></span>'
      + '<span class="nm">'+k.name+'</span><span class="cost">'+k.cost+'</span>'
      + '<span class="bl">'+k.blurb+'</span><span class="kb">'+k.key+'</span>';
    b.onclick = ()=>{ sel = t; syncUI(); };
    host.appendChild(b);
  });
}

function boot(){
  cv = document.getElementById('cv'); cx = cv.getContext('2d');
  loadProgress(); buildKit(); buildLevelList(); loadLevel(0);
  document.getElementById('brief').textContent = level().brief;

  cv.addEventListener('mousemove', e=>{ hover = tileFromEvent(e); });
  cv.addEventListener('mouseleave', ()=>{ hover = null; });
  cv.addEventListener('click', e=>{ const t = tileFromEvent(e); if (t) place(t.x,t.y); });
  cv.addEventListener('contextmenu', e=>{ e.preventDefault(); const t = tileFromEvent(e); if (t) remove(t.x,t.y); });

  document.getElementById('undo').onclick = undo;
  document.getElementById('clear').onclick = clearAll;
  document.getElementById('win-next').onclick = ()=>{ if (LV<LEVELS.length-1) loadLevel(LV+1); };
  document.getElementById('win-retry').onclick = ()=> loadLevel(LV);
  document.getElementById('mute').onclick = e=>{ muted = !muted; e.currentTarget.textContent = muted?'Sound off':'Sound on'; };

  addEventListener('keydown', e=>{
    if (e.key==='1') { sel='beacon'; syncUI(); }
    else if (e.key==='2') { sel='directional'; syncUI(); }
    else if (e.key==='3') { sel='repeater'; syncUI(); }
    else if (e.key==='u'||e.key==='z') undo();
    else if (e.key==='r') loadLevel(LV);
    else if (e.key==='n' && LV<LEVELS.length-1) loadLevel(LV+1);
  });
  addEventListener('resize', ()=>{ sizeCanvas(); });

  const _load = loadLevel;
  loadLevel = function(i){ _load(i); document.getElementById('brief').textContent = LEVELS[i].brief;
    document.getElementById('lvname').textContent = (i+1)+'. '+LEVELS[i].name; buildLevelList(); };
  loadLevel(0);
  requestAnimationFrame(draw);
}
addEventListener('DOMContentLoaded', boot);
})();
