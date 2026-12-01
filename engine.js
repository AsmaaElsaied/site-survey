// Site Survey — shared simulation core (used by the game and by the level verifier)
// Tiles: 0 void, 1 open, 2 wall, 3 zone (must be covered), 4 open but no placement
const VOID = 0, OPEN = 1, WALL = 2, ZONE = 3, NOPLACE = 4;

const KIT = {
  beacon:      { id:'beacon',      name:'Beacon',      cost:3, range:3, cone:0,  boost:0, key:'1',
                 blurb:'Omnidirectional. Cheap and dependable.' },
  directional: { id:'directional', name:'Directional', cost:4, range:6, cone:90, boost:0, key:'2',
                 blurb:'Long reach inside a 90° cone. Click again to rotate.' },
  repeater:    { id:'repeater',    name:'Repeater',    cost:5, range:2, cone:0,  boost:2, key:'3',
                 blurb:'Covers little. Adds +2 range to every other unit within 5 tiles.' },
};
const BOOST_RADIUS = 5;      // how far a repeater's help carries
const INTERFERE_PENALTY = 3; // range lost when two units sit on adjacent tiles

function parseMap(rows){
  const h = rows.length, w = rows[0].length;
  const tiles = [];
  for (let y=0;y<h;y++){
    const r = [];
    for (let x=0;x<w;x++){
      const c = rows[y][x];
      r.push(c==='#'?WALL : c==='o'?ZONE : c==='x'?NOPLACE : c==='.'?OPEN : VOID);
    }
    tiles.push(r);
  }
  return { w, h, tiles };
}

const isSolid = (g,x,y) => x<0||y<0||x>=g.w||y>=g.h || g.tiles[y][x]===WALL || g.tiles[y][x]===VOID;
// Zones are the thing being surveyed, not somewhere you can bolt a unit onto.
const canPlace = (g,x,y) => !isSolid(g,x,y) && g.tiles[y][x]!==NOPLACE && g.tiles[y][x]!==ZONE;

// Line of sight between two tile centres: walk the segment and reject if it crosses a solid tile.
function hasLOS(g, x0, y0, x1, y1){
  const dx = x1-x0, dy = y1-y0;
  const steps = Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) * 8);
  if (steps === 0) return true;
  for (let i=1;i<steps;i++){
    const t = i/steps;
    const x = Math.round(x0 + dx*t), y = Math.round(y0 + dy*t);
    if (isSolid(g,x,y)) return false;
  }
  return true;
}

const DIRS = [[1,0],[0,1],[-1,0],[0,-1]]; // E S W N

// Effective range of every unit after repeater boosts and adjacency interference.
function effectiveRanges(g, units){
  return units.map((u,i)=>{
    const spec = KIT[u.type];
    let r = spec.range;
    for (let j=0;j<units.length;j++){
      if (j===i) continue;
      const o = units[j];
      if (KIT[o.type].boost > 0){
        const d = Math.hypot(o.x-u.x, o.y-u.y);
        if (d <= BOOST_RADIUS && hasLOS(g,u.x,u.y,o.x,o.y)) r += KIT[o.type].boost;
      }
    }
    const jammed = units.some((o,j)=> j!==i && Math.max(Math.abs(o.x-u.x), Math.abs(o.y-u.y)) === 1);
    if (jammed) r -= INTERFERE_PENALTY;
    return { range: Math.max(1, r), jammed };
  });
}

// Signal strength per tile (0 = nothing), plus which zones are live.
function survey(g, units){
  const ranges = effectiveRanges(g, units);
  const signal = Array.from({length:g.h}, ()=> new Array(g.w).fill(0));
  units.forEach((u,i)=>{
    const R = ranges[i].range, spec = KIT[u.type];
    const [fx,fy] = DIRS[u.dir||0];
    const lo = Math.ceil(R);
    for (let y=Math.max(0,u.y-lo); y<=Math.min(g.h-1,u.y+lo); y++){
      for (let x=Math.max(0,u.x-lo); x<=Math.min(g.w-1,u.x+lo); x++){
        if (isSolid(g,x,y)) continue;
        const d = Math.hypot(x-u.x, y-u.y);
        if (d > R) continue;
        if (spec.cone > 0 && d > 0){
          const dot = ((x-u.x)*fx + (y-u.y)*fy) / d;
          if (dot < Math.cos(spec.cone*Math.PI/360)) continue;
        }
        if (!hasLOS(g,u.x,u.y,x,y)) continue;
        signal[y][x] = Math.max(signal[y][x], R - d + 1);
      }
    }
  });
  const zones = [], missing = [];
  for (let y=0;y<g.h;y++) for (let x=0;x<g.w;x++)
    if (g.tiles[y][x]===ZONE){ zones.push([x,y]); if (signal[y][x] <= 0) missing.push([x,y]); }
  return { signal, ranges, zones, missing, complete: missing.length===0 };
}

const spend = units => units.reduce((s,u)=> s + KIT[u.type].cost, 0);

if (typeof module !== 'undefined') module.exports = { VOID,OPEN,WALL,ZONE,NOPLACE,KIT,DIRS,BOOST_RADIUS,INTERFERE_PENALTY,parseMap,isSolid,canPlace,hasLOS,effectiveRanges,survey,spend };

if (typeof window !== 'undefined') window.SS = { VOID,OPEN,WALL,ZONE,NOPLACE,KIT,DIRS,BOOST_RADIUS,INTERFERE_PENALTY,parseMap,isSolid,canPlace,hasLOS,effectiveRanges,survey,spend };
