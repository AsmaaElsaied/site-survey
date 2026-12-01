// Level verifier: searches for a working layout so budget/par rest on a real, checked solution.
const P = __dirname + '/';
const E = require(P+'engine.js');
const { LEVELS } = require(P+'levels.js');

function candidates(g){
  const out = [];
  for (let y=0;y<g.h;y++) for (let x=0;x<g.w;x++){
    if (!E.canPlace(g,x,y)) continue;
    out.push({type:'beacon',x,y,dir:0});
    out.push({type:'repeater',x,y,dir:0});
    for (let d=0;d<4;d++) out.push({type:'directional',x,y,dir:d});
  }
  return out;
}

// How far every still-dark zone is from being reached. Gives the search a gradient
// to follow even when a unit (a repeater) covers nothing by itself.
function deficit(g, units){
  const s = E.survey(g, units);
  if (s.complete) return 0;
  let total = 0;
  for (const [zx,zy] of s.missing){
    let best = 99;
    units.forEach((u,i)=>{
      if (!E.hasLOS(g,u.x,u.y,zx,zy)) return;
      const d = Math.hypot(zx-u.x, zy-u.y);
      best = Math.min(best, Math.max(0, d - s.ranges[i].range));
    });
    total += Math.min(best, 20);
  }
  return total + s.missing.length * 25;
}

function greedy(g, cands, rng, maxUnits=6){
  let chosen = [];
  for (let step=0; step<maxUnits; step++){
    if (E.survey(g, chosen).complete) break;
    const base = deficit(g, chosen);
    let best = null, bestScore = 1e-9;
    for (const c of cands){
      if (chosen.some(u=>u.x===c.x&&u.y===c.y)) continue;
      const d = deficit(g, chosen.concat([c]));
      const gain = base - d;
      if (gain <= 0) continue;
      const score = gain / E.KIT[c.type].cost * (1 + rng()*0.6);
      if (score > bestScore){ bestScore = score; best = c; }
    }
    if (!best) return null;
    chosen.push(best);
  }
  return E.survey(g, chosen).complete ? chosen : null;
}

function prune(g, units){
  let cur = units.slice(), improved = true;
  while (improved){
    improved = false;
    for (let i=0;i<cur.length;i++){
      const t = cur.filter((_,j)=>j!==i);
      if (E.survey(g,t).complete){ cur = t; improved = true; break; }
    }
  }
  // try swapping any unit down to a cheaper type/aim in place
  for (let i=0;i<cur.length;i++){
    for (const type of ['beacon','directional','repeater']){
      if (E.KIT[type].cost >= E.KIT[cur[i].type].cost) continue;
      for (let d=0; d<(type==='directional'?4:1); d++){
        const t = cur.slice(); t[i] = {type,x:cur[i].x,y:cur[i].y,dir:d};
        if (E.survey(g,t).complete){ cur = t; break; }
      }
    }
  }
  return cur;
}

function exhaustiveSmall(g, cands){
  let best = null;
  for (const c of cands) if (E.survey(g,[c]).complete)
    if (!best || E.spend([c]) < E.spend(best)) best = [c];
  if (best) return best;
  for (let i=0;i<cands.length;i++) for (let j=i+1;j<cands.length;j++){
    if (cands[i].x===cands[j].x && cands[i].y===cands[j].y) continue;
    const pair = [cands[i],cands[j]];
    if (best && E.spend(pair) >= E.spend(best)) continue;
    if (E.survey(g,pair).complete) best = pair;
  }
  return best;
}

let seed = 987654321;
const rng = ()=> (seed = (seed*1103515245+12345) & 0x7fffffff) / 0x7fffffff;

const out = [];
for (const lvl of LEVELS){
  const g = E.parseMap(lvl.map);
  const cands = candidates(g);
  let best = exhaustiveSmall(g, cands);
  for (let t=0;t<120;t++){
    const sol = greedy(g, cands, rng);
    if (!sol) continue;
    const pr = prune(g, sol);
    if (!best || E.spend(pr) < E.spend(best)) best = pr;
  }
  if (!best){ console.log(`!! ${lvl.name}: NO SOLUTION FOUND`); out.push(null); continue; }
  const kinds = best.map(u=>({beacon:'B',directional:'D',repeater:'R'})[u.type]).sort().join('');
  console.log(`${lvl.name.padEnd(16)} par=${String(E.spend(best)).padStart(2)}  [${kinds.padEnd(5)}]`);
  out.push({ name: lvl.name, par: E.spend(best), units: best });
}
require('fs').writeFileSync(P+'par.json', JSON.stringify(out,null,1));
