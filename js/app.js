// ╔══════════════════════════════════════════════════════════════════╗
// ║  VOLTA MENEJERİ v3 — GELİŞMİŞ AI BEYİN + 6v6 + KALECİ         ║
// ║  Her oyuncu kendi rolüne özgü karar ağacıyla düşünür            ║
// ╚══════════════════════════════════════════════════════════════════╝

// ── Yardımcılar ─────────────────────────────────────────────────────
const $  = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
const LS = {
  roster:'vmm3_roster', formation:'vmm3_formation',
  lineup:'vmm3_lineup', tactic:'vmm3_tactic', week:'vmm3_week'
};
const clamp  = (v,a,b) => Math.max(a, Math.min(b, v));
const lerp   = (a,b,t) => a + (b-a)*t;
const dist   = (x1,y1,x2,y2) => Math.hypot(x1-x2, y1-y2);
const rand   = (a,b) => a + Math.random()*(b-a);
const randn  = () => (Math.random()+Math.random()+Math.random()+Math.random()-2);
const shuffle= a => { for(let i=a.length-1;i>0;i--){const j=0|Math.random()*(i+1);[a[i],a[j]]=[a[j],a[i]];} return a; };

function ptLineDist(px,py,x1,y1,x2,y2){
  const dx=x2-x1, dy=y2-y1, len2=dx*dx+dy*dy;
  if(!len2) return dist(px,py,x1,y1);
  const t=clamp(((px-x1)*dx+(py-y1)*dy)/len2,0,1);
  return dist(px,py, x1+t*dx, y1+t*dy);
}
// Çizgi segmenti kesişim kontrolü
function segmentsIntersect(ax,ay,bx,by,cx,cy,dx,dy){
  const d1x=bx-ax,d1y=by-ay,d2x=dx-cx,d2y=dy-cy;
  const cross=d1x*d2y-d1y*d2x; if(Math.abs(cross)<1e-9) return false;
  const t=((cx-ax)*d2y-(cy-ay)*d2x)/cross;
  const u=((cx-ax)*d1y-(cy-ay)*d1x)/cross;
  return t>=0&&t<=1&&u>=0&&u<=1;
}

function overallRating(p){
  const s=p.stats;
  if(p.pref==='GK') return Math.round((s.gk*2+s.physical+s.speed+s.defense)/5);
  return Math.round((s.attack+s.defense+s.speed+s.physical+s.passing)/5);
}
function ovrClass(ovr){ return ovr>=82?'ovr-elite':ovr>=72?'ovr-good':ovr>=60?'ovr-avg':'ovr-weak'; }

// ── Canvas ──────────────────────────────────────────────────────────
const CW=900, CH=540;
const GOAL_TOP   = CH*0.35;
const GOAL_BOT   = CH*0.65;
const GOAL_DEPTH = 18;

// ── Rol Tanımları (6v6 — GK dahil) ─────────────────────────────────
const ROLES = {
  GK:{ label:'GK', label_tr:'Kaleci',       weights:{gk:.7,physical:.15,speed:.15}, roam:55,  spacing:30 },
  CB:{ label:'CB', label_tr:'Stoper',       weights:{defense:.6,physical:.4},       roam:68,  spacing:38 },
  FB:{ label:'FB', label_tr:'Bek',          weights:{defense:.5,speed:.5},          roam:82,  spacing:40 },
  DM:{ label:'DM', label_tr:'Ön Libero',    weights:{defense:.55,passing:.45},      roam:90,  spacing:40 },
  AM:{ label:'AM', label_tr:'Ofansif Orta', weights:{attack:.5,passing:.5},         roam:105, spacing:44 },
  WG:{ label:'WG', label_tr:'Kanat',        weights:{speed:.5,attack:.5},           roam:115, spacing:44 },
  ST:{ label:'ST', label_tr:'Forvet',       weights:{attack:.65,physical:.35},      roam:100, spacing:46 },
};

// ── Dizilişler (5 alan oyuncusu + GK otomatik) ──────────────────────
const FORMATIONS = {
  '1-2-1':[
    {id:'S0',role:'GK', xp:.06, yp:.50},
    {id:'S1',role:'CB', xp:.20, yp:.50},
    {id:'S2',role:'DM', xp:.36, yp:.36},
    {id:'S3',role:'AM', xp:.54, yp:.64},
    {id:'S4',role:'WG', xp:.66, yp:.26},
    {id:'S5',role:'ST', xp:.82, yp:.50},
  ],
  '2-1-1':[
    {id:'S0',role:'GK', xp:.06, yp:.50},
    {id:'S1',role:'CB', xp:.18, yp:.32},
    {id:'S2',role:'FB', xp:.18, yp:.68},
    {id:'S3',role:'AM', xp:.48, yp:.50},
    {id:'S4',role:'WG', xp:.66, yp:.30},
    {id:'S5',role:'ST', xp:.82, yp:.56},
  ],
  '1-1-2':[
    {id:'S0',role:'GK', xp:.06, yp:.50},
    {id:'S1',role:'CB', xp:.18, yp:.50},
    {id:'S2',role:'DM', xp:.36, yp:.50},
    {id:'S3',role:'WG', xp:.56, yp:.25},
    {id:'S4',role:'WG', xp:.56, yp:.75},
    {id:'S5',role:'ST', xp:.82, yp:.50},
  ],
  '2-2-0':[
    {id:'S0',role:'GK', xp:.06, yp:.50},
    {id:'S1',role:'CB', xp:.18, yp:.32},
    {id:'S2',role:'CB', xp:.18, yp:.68},
    {id:'S3',role:'DM', xp:.42, yp:.36},
    {id:'S4',role:'AM', xp:.62, yp:.64},
    {id:'S5',role:'ST', xp:.82, yp:.50},
  ],
};

// ── Taktikler ────────────────────────────────────────────────────────
const TACTICS = {
  tiki_taka:{
    name_tr:'Tiki Taka',   key:'passing',
    passBias:.88, wingBias:.28, pressInt:.50, lineH:.16,
    counterTrig:.20, defDepth:.40, riskFactor:.28, tempo:1.18, busFactor:.00,
    desc:'Kısa pas üçgenleri, top kontrolü, kompakt alan',
  },
  wings:{
    name_tr:'Kanat Oyunu', key:'speed',
    passBias:.56, wingBias:.95, pressInt:.55, lineH:.26,
    counterTrig:.35, defDepth:.46, riskFactor:.44, tempo:1.22, busFactor:.00,
    desc:'Kanatları kullan, derin koş, orta yap',
  },
  counter:{
    name_tr:'Kontra Atak', key:'attack',
    passBias:.46, wingBias:.56, pressInt:.36, lineH:-.06,
    counterTrig:.92, defDepth:.74, riskFactor:.54, tempo:1.32, busFactor:.00,
    desc:'Derinde bekle, topu kapınca hızlı çık',
  },
  gegen:{
    name_tr:'Gegen Pres',  key:'physical',
    passBias:.50, wingBias:.50, pressInt:.96, lineH:.38,
    counterTrig:.54, defDepth:.28, riskFactor:.78, tempo:1.55, busFactor:.00,
    desc:'Önde yoğun baskı, hızlı top kazanma',
  },
  park:{
    name_tr:'Otobüs Park', key:'defense',
    passBias:.40, wingBias:.26, pressInt:.16, lineH:-.24,
    counterTrig:.26, defDepth:.98, riskFactor:.16, tempo:.85, busFactor:.58,
    desc:'Derin blok, şut açısı kapat, bekle',
  },
};

// ── Global State ─────────────────────────────────────────────────────
const G = {
  players:[], clubRoster:new Set(),
  formation:'1-2-1', lineup:{}, tactic:'tiki_taka', week:1,
  opponent:{ name:'Sokak Yıldızları', lineup:[], tactic:'counter', adaptTimer:0 },
  sim:{
    running:false, paused:false,
    minute:0, maxMin:90,
    score:{home:0,away:0}, xg:{home:0,away:0}, shots:{home:0,away:0},
    possFrames:{home:0,away:0},
    speed:1,
    ball:{ x:CW*.28,y:CH/2, vx:0,vy:0, friction:.91, carrier:null, phase:'loose', lastKicker:null },
    home:[], away:[],
    logicHz:60, lastTs:0, accum:0,
    minuteAccum:0, minuteMs:700,
    counterTimer:0, interchangeCd:0,
    tackleCd: new Map(),   // slotId → cooldown sn
    eventCd:  new Map(),   // oyuncu slotId → olay bekleme sn
  },
};

// ═══════════════════════════════════════════════════════════════════
// BAŞLATMA
// ═══════════════════════════════════════════════════════════════════
async function init(){
  await loadPlayers();
  loadStorage();
  bindUI();
  renderAll();
  setupCanvas();
}

async function loadPlayers(){
  const res = await fetch('./db/players.json');
  const raw = await res.json();
  G.players = raw.map(p=>({
    ...p,
    // stats'ı flat erişim için kopyala (geriye dönük uyumluluk)
    attack:  p.stats.attack,
    defense: p.stats.defense,
    speed:   p.stats.speed,
    physical:p.stats.physical,
    passing: p.stats.passing,
    gk:      p.stats.gk,
  }));
}

function loadStorage(){
  const r=localStorage.getItem(LS.roster);
  if(r){ G.clubRoster=new Set(JSON.parse(r)); }
  else {
    const ids=G.players.map(p=>p.id); shuffle(ids);
    G.clubRoster=new Set(ids.slice(0,14));
    // GK garantisi
    const gk=G.players.find(p=>p.pref==='GK');
    if(gk) G.clubRoster.add(gk.id);
    saveRoster();
  }
  const f=localStorage.getItem(LS.formation); if(f&&FORMATIONS[f]) G.formation=f;
  const l=localStorage.getItem(LS.lineup);    if(l){try{G.lineup=JSON.parse(l);}catch{G.lineup={};}}
  const t=localStorage.getItem(LS.tactic);    if(t&&TACTICS[t]) G.tactic=t;
  const w=localStorage.getItem(LS.week);      if(w) G.week=+w;
  buildOpponent(true);
}

const saveRoster    = ()=>localStorage.setItem(LS.roster,    JSON.stringify([...G.clubRoster]));
const saveFormation = ()=>localStorage.setItem(LS.formation, G.formation);
const saveLineup    = ()=>localStorage.setItem(LS.lineup,    JSON.stringify(G.lineup));
const saveTactic    = ()=>localStorage.setItem(LS.tactic,    G.tactic);
const saveWeek      = ()=>localStorage.setItem(LS.week,      G.week);

// ── Rakip ─────────────────────────────────────────────────────────
function buildOpponent(onInit=false){
  let pool=G.players.filter(p=>!G.clubRoster.has(p.id)); if(pool.length<6) pool=[...G.players];
  shuffle(pool);
  const slots=FORMATIONS[G.formation];
  const lineup=[];
  for(const sl of slots){
    let idx=pool.findIndex(p=>p.pref===sl.role); if(idx===-1) idx=0;
    lineup.push({role:sl.role,player:pool[idx],slotId:'A'+sl.id}); pool.splice(idx,1);
  }
  G.opponent.lineup=lineup;
  G.opponent.tactic=Object.keys(TACTICS)[0|Math.random()*Object.keys(TACTICS).length];
  G.opponent.name=['Sokak Yıldızları','Beton Duvar','Fırtına FC','Küçük Ajax','Volta Mafia'][0|Math.random()*5];
  G.opponent.adaptTimer=0;
  if(!onInit) addLog(`Rakip: ${G.opponent.name} · ${TACTICS[G.opponent.tactic].name_tr}`,'info');
  updateScoreBar();
}

function opponentAdapt(){
  if(G.sim.minute<10) return;
  G.opponent.adaptTimer-=G.sim.logicHz;
  if(G.opponent.adaptTimer>0) return;
  const losing=G.sim.score.away<G.sim.score.home;
  const leading=G.sim.score.away>G.sim.score.home;
  const keys=losing?['gegen','wings','counter']:leading?['park','tiki_taka']:Object.keys(TACTICS);
  const pick=keys[0|Math.random()*keys.length];
  if(pick!==G.opponent.tactic){
    G.opponent.tactic=pick;
    addLog(`Rakip taktik: ${TACTICS[pick].name_tr}`,'info');
    updateScoreBar();
  }
  G.opponent.adaptTimer=(30+Math.random()*30)*G.sim.logicHz;
}

// ═══════════════════════════════════════════════════════════════════
// UI
// ═══════════════════════════════════════════════════════════════════
function bindUI(){
  $$('.nav-btn').forEach(btn=>btn.addEventListener('click',()=>{
    $$('.nav-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    $$('.page').forEach(p=>p.classList.remove('active'));
    $(`#page-${btn.dataset.page}`).classList.add('active');
  }));
  $('#goNextMatch')?.addEventListener('click',()=>{
    $$('.nav-btn').forEach(b=>b.classList.remove('active'));
    $('[data-page="mac"]').classList.add('active');
    $$('.page').forEach(p=>p.classList.remove('active'));
    $('#page-mac').classList.add('active');
  });
  $('#formationBtns')?.addEventListener('click',e=>{
    const btn=e.target.closest('.fmn-btn'); if(!btn) return;
    G.formation=btn.dataset.f; saveFormation();
    $$('.fmn-btn').forEach(b=>b.classList.remove('active')); btn.classList.add('active');
    const valid=new Set(FORMATIONS[G.formation].map(s=>s.id));
    for(const k of Object.keys(G.lineup)) if(!valid.has(k)) delete G.lineup[k];
    saveLineup(); renderTaktik(); updateFitUI();
  });
  $('#tacticCards')?.addEventListener('click',e=>{
    const card=e.target.closest('.tactic-card'); if(!card) return;
    G.tactic=card.dataset.t; saveTactic();
    $$('.tactic-card').forEach(c=>c.classList.remove('active')); card.classList.add('active');
    updateFitUI();
  });
  $('#searchInput')?.addEventListener('input', renderTransfer);
  $('#roleFilter')?.addEventListener('change', renderTransfer);
  $('#sortFilter')?.addEventListener('change', renderTransfer);
  $('#startMatch')?.addEventListener('click', startMatch);
  $('#pauseMatch')?.addEventListener('click', pauseMatch);
  $('#resetMatch')?.addEventListener('click', ()=>resetMatch(true));
  $$('.spd-btn').forEach(btn=>btn.addEventListener('click',()=>{
    $$('.spd-btn').forEach(b=>b.classList.remove('active')); btn.classList.add('active');
    G.sim.speed=+btn.dataset.s;
  }));
}

function syncUI(){
  $$('.tactic-card').forEach(c=>c.classList.toggle('active',c.dataset.t===G.tactic));
  $$('.fmn-btn').forEach(b=>b.classList.toggle('active',b.dataset.f===G.formation));
}
function renderAll(){ syncUI(); renderTaktik(); renderTransfer(); renderLineups(); updateFitUI(); updateScoreBar(); }

// ── Taktik Sayfası ────────────────────────────────────────────────
function renderTaktik(){ renderPitchSlots(); renderBench(); renderSquadInfo(); }

function renderPitchSlots(){
  const cont=$('#pitchSlots'); if(!cont) return;
  cont.innerHTML='';
  for(const slot of FORMATIONS[G.formation]){
    const pid=G.lineup[slot.id];
    const player=pid?G.players.find(p=>p.id===pid):null;
    const zone=document.createElement('div');
    zone.className='slot-zone'+(player?' filled':'');
    zone.style.left=`${slot.xp*100}%`; zone.style.top=`${slot.yp*100}%`;
    zone.dataset.slotId=slot.id; zone.dataset.role=slot.role;
    if(player){
      const ovr=overallRating(player);
      zone.innerHTML=`<button class="slot-remove">×</button>
        <span class="slot-filled-role">${slot.role}</span>
        <span class="slot-filled-name">${player.name.split(' ')[0]}</span>
        <span class="slot-filled-name" style="font-size:9px;color:var(--text3)">${ovr}</span>`;
      zone.querySelector('.slot-remove').addEventListener('click',e=>{
        e.stopPropagation(); delete G.lineup[slot.id]; saveLineup(); renderTaktik(); updateFitUI();
      });
    } else { zone.innerHTML=`<span class="slot-role">${slot.role}</span>`; }
    zone.addEventListener('dragover',e=>{e.preventDefault();zone.classList.add('dragover');});
    zone.addEventListener('dragleave',()=>zone.classList.remove('dragover'));
    zone.addEventListener('drop',e=>{
      e.preventDefault(); zone.classList.remove('dragover');
      const pid2=+e.dataTransfer.getData('playerId'); if(!pid2) return;
      // Pozisyon uyumu kontrolü
      const p=G.players.find(x=>x.id===pid2);
      if(p && slot.role==='GK' && p.pref!=='GK'){
        if(!confirm(`${p.name} kaleci değil. Yine de yerleştir?`)) return;
      }
      for(const k of Object.keys(G.lineup)) if(G.lineup[k]===pid2) delete G.lineup[k];
      G.lineup[slot.id]=pid2; saveLineup(); renderTaktik(); updateFitUI();
    });
    cont.appendChild(zone);
  }
}

function renderBench(){
  const list=$('#benchList'); if(!list) return; list.innerHTML='';
  const usedIds=new Set(Object.values(G.lineup));
  const bench=G.players.filter(p=>G.clubRoster.has(p.id)&&!usedIds.has(p.id));
  if(!bench.length){list.innerHTML='<span style="font-size:12px;color:var(--text3)">Tüm oyuncular sahada.</span>';return;}
  for(const p of bench){
    const card=document.createElement('div');
    card.className='bench-card'; card.draggable=true; card.dataset.playerId=p.id;
    const ovr=overallRating(p);
    card.innerHTML=`<span class="bench-pos">${p.pref}</span>
      <span class="bench-name">${p.name.split(' ')[0]}</span>
      <span class="bench-ovr ${ovrClass(ovr)}">${ovr}</span>`;
    card.addEventListener('dragstart',e=>{e.dataTransfer.setData('playerId',p.id);card.classList.add('dragging');});
    card.addEventListener('dragend',()=>card.classList.remove('dragging'));
    list.appendChild(card);
  }
}

function renderSquadInfo(){
  const cont=$('#squadInfoList'); if(!cont) return; cont.innerHTML='';
  for(const slot of FORMATIONS[G.formation]){
    const pid=G.lineup[slot.id];
    const player=pid?G.players.find(p=>p.id===pid):null;
    const row=document.createElement('div'); row.className='squad-info-row';
    if(player){
      const ovr=overallRating(player);
      row.innerHTML=`<span class="sir-pos">${slot.role}</span>
        <span class="sir-name">${player.name}</span>
        <span class="sir-ovr ${ovrClass(ovr)}">${ovr}</span>`;
    } else {
      row.innerHTML=`<span class="sir-pos" style="color:var(--text3)">${slot.role}</span>
        <span class="sir-name sir-empty">Boş</span><span class="sir-ovr">—</span>`;
    }
    cont.appendChild(row);
  }
}

function updateFitUI(){
  const lineup=getHomeLineup();
  let sum=0,cnt=0,bonus=0;
  const tac=TACTICS[G.tactic];
  for(const sl of lineup){
    if(!sl.player) continue;
    const w=ROLES[sl.role]?.weights||{}; let s=0;
    for(const k of Object.keys(w)) s+=(sl.player[k]||0)*w[k];
    sum+=s; cnt++;
    if(sl.player.pref===sl.role) bonus+=4;
  }
  const score=cnt?clamp((sum/cnt+bonus)/(100+cnt*4),0,1):0;
  const pct=Math.round(score*100);
  const offset=213.6*(1-score);
  const fill=$('#fitRingFill');
  if(fill){fill.style.strokeDashoffset=offset;fill.style.stroke=pct>=70?'#4ade80':pct>=50?'#fbbf24':'#f87171';}
  const pctEl=$('#fitPct'); if(pctEl) pctEl.textContent=cnt?pct+'%':'—';
  const det=$('#fitDetails'); if(det) det.textContent=cnt?`${tac.name_tr} · Uygunluk %${pct}\n${tac.desc}`:'Oyuncuları yerleştir.';
}

// ── Transfer ──────────────────────────────────────────────────────
function renderTransfer(){
  const search=($('#searchInput')?.value||'').toLowerCase();
  const role=$('#roleFilter')?.value||'';
  const sort=$('#sortFilter')?.value||'overall';
  const all=[...G.players].filter(p=>{
    if(role&&p.pref!==role) return false;
    if(search&&!p.name.toLowerCase().includes(search)) return false;
    return true;
  });
  all.sort((a,b)=>sort==='overall'?overallRating(b)-overallRating(a):(b[sort]||0)-(a[sort]||0));
  renderPlayerList('#clubRoster',all.filter(p=>G.clubRoster.has(p.id)),p=>{
    const btn=document.createElement('button'); btn.className='btn-release'; btn.textContent='ÇIKAR';
    btn.addEventListener('click',()=>{
      if(G.clubRoster.size<=6){alert('Min 6 oyuncu gerekli.');return;}
      for(const k of Object.keys(G.lineup)) if(G.lineup[k]===p.id) delete G.lineup[k];
      G.clubRoster.delete(p.id); saveRoster(); saveLineup(); renderAll();
    }); return btn;
  });
  renderPlayerList('#freeAgents',all.filter(p=>!G.clubRoster.has(p.id)),p=>{
    const btn=document.createElement('button'); btn.className='btn-sign'; btn.textContent='İMZALA';
    btn.addEventListener('click',()=>{G.clubRoster.add(p.id);saveRoster();renderAll();}); return btn;
  });
  const rc=$('#rosterCount'); if(rc) rc.textContent=`${G.clubRoster.size} oyuncu`;
  const fc=$('#freeCount');   if(fc) fc.textContent=`${all.filter(p=>!G.clubRoster.has(p.id)).length} oyuncu`;
}

function renderPlayerList(sel,players,actionFn){
  const cont=$(sel); if(!cont) return; cont.innerHTML='';
  for(const p of players){
    const ovr=overallRating(p);
    const card=document.createElement('div'); card.className='player-card-tr';
    const isGK=p.pref==='GK';
    card.innerHTML=`<div class="pc-ovr-badge ${ovrClass(ovr)}">${ovr}</div>
      <div class="pc-info">
        <div class="pc-name">${p.name} <span style="font-size:10px;color:var(--text3)">${p.age||''}</span></div>
        <div class="pc-pos">${p.pref} · ${ROLES[p.pref]?.label_tr||p.pref}</div>
        <div class="pc-stats">
          ${isGK
            ?`<span class="pc-stat">KAL <span>${p.gk}</span></span>
              <span class="pc-stat">FİZ <span>${p.physical}</span></span>
              <span class="pc-stat">HIZ <span>${p.speed}</span></span>`
            :`<span class="pc-stat">ATK <span>${p.attack}</span></span>
              <span class="pc-stat">DEF <span>${p.defense}</span></span>
              <span class="pc-stat">HIZ <span>${p.speed}</span></span>
              <span class="pc-stat">FİZ <span>${p.physical}</span></span>
              <span class="pc-stat">PAS <span>${p.passing}</span></span>`}
        </div>
      </div>
      <div class="pc-action"></div>`;
    card.querySelector('.pc-action').appendChild(actionFn(p));
    cont.appendChild(card);
  }
}

// ── Lineup & Skor ────────────────────────────────────────────────
function getHomeLineup(){
  return FORMATIONS[G.formation].map(s=>({
    role:s.role, slotId:s.id, xp:s.xp, yp:s.yp,
    player:G.players.find(p=>p.id===G.lineup[s.id])
  }));
}
function isLineupReady(){
  return FORMATIONS[G.formation].every(s=>G.lineup[s.id]);
}
function updateScoreBar(){
  const aN=$('#awayName'); if(aN) aN.textContent=G.opponent.name;
  const hT=$('#homeTacticBadge'); if(hT) hT.textContent=TACTICS[G.tactic].name_tr;
  const aT=$('#awayTacticBadge'); if(aT) aT.textContent=TACTICS[G.opponent.tactic].name_tr;
  const wk=$('#weekNum'); if(wk) wk.textContent=G.week;
}
function renderLineups(){
  const ulH=$('#homeLineupList'),ulA=$('#awayLineupList'); if(!ulH||!ulA) return;
  ulH.innerHTML=''; ulA.innerHTML='';
  for(const sl of getHomeLineup()){
    const li=document.createElement('li');
    li.innerHTML=`<span class="li-role">${sl.role}</span>${sl.player?sl.player.name:'—'}`;
    ulH.appendChild(li);
  }
  for(const sl of G.opponent.lineup){
    const li=document.createElement('li');
    li.innerHTML=`<span class="li-role">${sl.role}</span>${sl.player?sl.player.name:'—'}`;
    ulA.appendChild(li);
  }
}

// ═══════════════════════════════════════════════════════════════════
// CANVAS
// ═══════════════════════════════════════════════════════════════════
const canvas=$('#pitchCanvas');
const ctx=canvas.getContext('2d');
function setupCanvas(){ drawField(); }

// ═══════════════════════════════════════════════════════════════════
// MAÇ BAŞLATMA
// ═══════════════════════════════════════════════════════════════════
function startMatch(){
  if(!isLineupReady()){alert('Tüm 6 pozisyonu (GK dahil) doldur!');return;}
  buildOpponent();
  resetSim();
  G.sim.running=true; G.sim.paused=false;
  addLog('Maç başladı!','info');
  G.sim.lastTs=performance.now();
  requestAnimationFrame(gameLoop);
}
function pauseMatch(){
  if(!G.sim.running) return;
  G.sim.paused=!G.sim.paused;
  addLog(G.sim.paused?'Duraklat.':'Devam.','info');
  if(!G.sim.paused){G.sim.lastTs=performance.now();requestAnimationFrame(gameLoop);}
}
function resetMatch(full=false){
  G.sim.running=false; G.sim.paused=false;
  if(full){resetSim();renderLineups();}
  $('#score').textContent='0 — 0';
  $('#matchMinute').textContent="0'";
  $('#matchLog').innerHTML='';
  drawFrame();
}

function resetSim(){
  const s=G.sim;
  s.minute=0; s.score={home:0,away:0}; s.xg={home:0,away:0}; s.shots={home:0,away:0};
  s.possFrames={home:0,away:0};
  s.accum=0; s.minuteAccum=0; s.counterTimer=0; s.interchangeCd=0;
  s.tackleCd.clear(); s.eventCd.clear();
  s.ball={x:CW*.28,y:CH/2,vx:0,vy:0,friction:.91,carrier:null,phase:'loose',lastKicker:null};
  s.home=[]; s.away=[];
  initPlayers();
  assignKickoff('home');
  updateMatchStats();
  renderLineups();
  updateScoreBar();
}

// ═══════════════════════════════════════════════════════════════════
// OYUNCU OLUŞTURMA
// ═══════════════════════════════════════════════════════════════════
function initPlayers(){
  const s=G.sim;
  const homeSlots=FORMATIONS[G.formation];
  const homeLineup=getHomeLineup();
  const awayLineup=G.opponent.lineup;

  s.home=homeSlots.map((sl,i)=>{
    const px=sl.xp*CW*0.84+20, py=sl.yp*CH;
    return makeDynPlayer(sl.role,sl.id,px,py,homeLineup[i].player,'home');
  });
  s.away=homeSlots.map((sl,i)=>{
    const px=CW-(sl.xp*CW*0.84+20), py=sl.yp*CH;
    return makeDynPlayer(sl.role,'A'+sl.id,px,py,awayLineup[i].player,'away');
  });
}

function makeDynPlayer(role,slotId,sx,sy,playerRef,team){
  return {
    role, slotId, playerRef, team,
    x:sx, y:sy, vx:0, vy:0,
    tx:sx, ty:sy,
    fx:sx, fy:sy,
    rx:sx, ry:sy,     // render konum (lerp)
    stamina:100,
    hasBall:false,
    // AI beyin durumu
    brain:{
      state:'position',      // position|chase|support|mark|press|carry|gk_ready|runner
      targetTTL:0,
      actionCd:0,            // bu oyuncunun olay bekleme süresi
      lastDecision:null,     // son karar tipi
      scanResult:null,       // son bakış sonucu
      panicMode:false,
    },
  };
}

// ── Kickoff ────────────────────────────────────────────────────────
function assignKickoff(team){
  const s=G.sim;
  const arr=team==='home'?s.home:s.away;
  const order=['AM','DM','ST','WG','FB','CB'];
  const gk=arr.find(p=>p.role==='GK');
  const carrier=arr.filter(p=>p.role!=='GK'&&p.playerRef)
    .sort((a,b)=>order.indexOf(a.role)-order.indexOf(b.role))[0];
  const kx=team==='home'?CW*.28:CW*.72, ky=CH/2;
  s.ball.x=kx; s.ball.y=ky; s.ball.vx=0; s.ball.vy=0;
  s.ball.carrier=null; s.ball.phase='loose'; s.ball.lastKicker=null;
  if(carrier){ carrier.x=kx; carrier.y=ky; carrier.rx=kx; carrier.ry=ky; pickUp(carrier); }
  // GK'yı pozisyona gönder
  if(gk){ gk.tx=gk.fx; gk.ty=gk.fy; }
}

function pickUp(p){
  if(!p||!p.playerRef) return;
  dropBall();
  G.sim.ball.carrier=p; G.sim.ball.phase='carried';
  p.hasBall=true;
  G.sim.possFrames[p.team]++;
}
function dropBall(){
  const prev=G.sim.ball.carrier;
  if(prev){ prev.hasBall=false; G.sim.ball.lastKicker=prev; }
  G.sim.ball.carrier=null; G.sim.ball.phase='loose';
}

// ═══════════════════════════════════════════════════════════════════
// GAME LOOP
// ═══════════════════════════════════════════════════════════════════
function gameLoop(ts){
  if(!G.sim.running||G.sim.paused) return;
  const raw=ts-G.sim.lastTs; G.sim.lastTs=ts;
  const dt=Math.min(raw,50)*G.sim.speed;
  G.sim.accum+=dt; G.sim.minuteAccum+=dt;
  const stepMs=1000/G.sim.logicHz;
  while(G.sim.accum>=stepMs){ logicTick(stepMs/1000); G.sim.accum-=stepMs; }
  while(G.sim.minuteAccum>=G.sim.minuteMs){
    G.sim.minute++; G.sim.minuteAccum-=G.sim.minuteMs;
    $('#matchMinute').textContent=`${G.sim.minute}'`;
    if(G.sim.minute>=G.sim.maxMin){endMatch();return;}
    opponentAdapt();
  }
  // Render lerp
  for(const p of [...G.sim.home,...G.sim.away]){ p.rx=lerp(p.rx,p.x,.38); p.ry=lerp(p.ry,p.y,.38); }
  drawFrame();
  updateMatchStats();
  if(G.sim.running) requestAnimationFrame(gameLoop);
}

function endMatch(){
  G.sim.running=false;
  const s=G.sim.score;
  const res=s.home>s.away?'Kazandık! 🏆':s.home<s.away?'Kaybettik.':'Berabere.';
  addLog(`MAÇ BİTTİ ${s.home}–${s.away} · ${res}`,'goal');
  G.week++; saveWeek(); $('#weekNum').textContent=G.week;
}

// ═══════════════════════════════════════════════════════════════════
// MANTIK ADIMI
// ═══════════════════════════════════════════════════════════════════
function logicTick(dt){
  const s=G.sim;
  const homeTac=TACTICS[G.tactic], awayTac=TACTICS[G.opponent.tactic];

  // Soğuma azalt
  s.tackleCd.forEach((v,k)=>{ const nv=v-dt; nv<=0?s.tackleCd.delete(k):s.tackleCd.set(k,nv); });
  s.eventCd.forEach ((v,k)=>{ const nv=v-dt; nv<=0?s.eventCd.delete(k):s.eventCd.set(k,nv); });
  if(s.interchangeCd>0) s.interchangeCd-=dt; else { doInterchange(); s.interchangeCd=rand(7,13); }
  if(s.counterTimer>0) s.counterTimer-=dt;

  // 1. Taktik çapa güncelle
  updateAnchors(s.home, homeTac, 'home');
  updateAnchors(s.away, awayTac, 'away');

  // 2. AI beyin — her oyuncu düşünür
  for(const p of s.home) thinkPlayer(p, homeTac, awayTac);
  for(const p of s.away) thinkPlayer(p, awayTac, homeTac);

  // 3. Ayrışma
  separatePlayers([...s.home,...s.away]);

  // 4. Hareket (fizik)
  for(const p of [...s.home,...s.away]) movePlayer(p,dt);

  // 5. Top fiziği
  updateBallPhysics(dt);

  // 6. Top kapma
  checkPickup();

  // 7. Stamina
  staminaTick(dt,homeTac,awayTac);
}

// ═══════════════════════════════════════════════════════════════════
//  ██████  ████████ OYUNCU BEYNİ ████████ ██████
//  Her rol farklı düşünür: scan → evaluate → decide → execute
// ═══════════════════════════════════════════════════════════════════
function thinkPlayer(p, myTac, oppTac){
  const s=G.sim;
  const b=s.ball;
  const isHome=p.team==='home';
  const myArr=isHome?s.home:s.away;
  const oppArr=isHome?s.away:s.home;
  const br=p.brain;

  br.targetTTL-=1/s.logicHz;
  if(br.actionCd>0){ br.actionCd-=1/s.logicHz; }

  // Özel rol: Kaleci
  if(p.role==='GK'){ thinkGK(p,myTac,oppTac,myArr,oppArr,isHome); return; }

  // ── DURUM MAKİNESİ ──────────────────────────────────
  // Ben topu taşıyorum
  if(b.carrier===p){
    thinkCarrier(p,myTac,oppTac,myArr,oppArr,isHome);
    return;
  }

  // Rakip topta
  if(b.carrier && oppArr.includes(b.carrier)){
    thinkDefender(p,myTac,oppTac,myArr,oppArr,isHome,b.carrier);
    return;
  }

  // Takımım topta
  if(b.carrier && myArr.includes(b.carrier)){
    thinkOffSupport(p,myTac,myArr,oppArr,isHome,b.carrier);
    return;
  }

  // Top serbest
  thinkLooseBall(p,myArr,oppArr,isHome);
}

// ──────────────────────────────────────────────────────
// 🧠 TAŞIYICI BEYNİ — Etrafı tara, karar ver
// ──────────────────────────────────────────────────────
function thinkCarrier(p, myTac, oppTac, myArr, oppArr, isHome){
  const s=G.sim;
  const br=p.brain;
  if(br.actionCd>0){ carryMove(p,isHome); return; }

  // ── SAHAYA BAKIŞ (SCAN) ──────────────────────────────
  const scan=scanField(p, myArr, oppArr, isHome);
  br.scanResult=scan;

  // ── BASKI DEĞERLENDİRME ──────────────────────────────
  const pressure=scan.nearestOppDist;
  const underPressure=pressure<30;
  const highPressure=pressure<20;

  // ── ROL BAZLI KARAR AĞACI ───────────────────────────
  let decision;

  if(p.role==='ST'){
    // Forvet: şut öncelikli, risk sever
    decision=brainST(p,scan,myTac,oppTac,isHome,underPressure,highPressure);
  } else if(p.role==='WG'){
    // Kanat: bireysel, hız, orta
    decision=brainWG(p,scan,myTac,oppTac,isHome,underPressure,highPressure);
  } else if(p.role==='AM'){
    // Ofansif Orta: yaratıcı pas, şut
    decision=brainAM(p,scan,myTac,oppTac,isHome,underPressure,highPressure);
  } else if(p.role==='DM'){
    // Ön Libero: güvenli pas, alan koru
    decision=brainDM(p,scan,myTac,oppTac,isHome,underPressure,highPressure);
  } else {
    // CB/FB: basit, güvenli
    decision=brainDefPlayer(p,scan,myTac,oppTac,isHome,underPressure,highPressure);
  }

  br.lastDecision=decision;
  br.actionCd=rand(0.35,0.65);

  executeDecision(p,decision,scan,myTac,oppTac,myArr,oppArr,isHome);
}

// ── SAHA TARAMA ───────────────────────────────────────
function scanField(p, myArr, oppArr, isHome){
  const s=G.sim;
  const b=s.ball;
  const goalX=isHome?CW-GOAL_DEPTH:GOAL_DEPTH;
  const myGoalX=isHome?GOAL_DEPTH:CW-GOAL_DEPTH;
  const dir=isHome?1:-1;

  // Rakip oyuncular
  const opps=oppArr.filter(q=>q.playerRef);
  const nearestOpp=opps.sort((a,b2)=>dist(p.x,p.y,a.x,a.y)-dist(p.x,p.y,b2.x,b2.y))[0];

  // Pas seçeneklerini değerlendir
  const passOptions=evaluatePassOptions(p,myArr,oppArr,isHome,goalX,dir);

  // Şut değerlendir
  const shotEval=evaluateShot(p,oppArr,isHome,goalX);

  // İlerleme (0..1)
  const progress=isHome?p.x/CW:(CW-p.x)/CW;

  // GK konumu
  const oppGK=oppArr.find(q=>q.role==='GK');

  return {
    nearestOppDist: nearestOpp?dist(p.x,p.y,nearestOpp.x,nearestOpp.y):999,
    nearestOpp,
    passOptions,
    shotEval,
    progress,
    oppGK,
    goalX, myGoalX, dir,
  };
}

// ── PAS SEÇENEKLERİNİ PUANLA ──────────────────────────
function evaluatePassOptions(carrier, myArr, oppArr, isHome, goalX, dir){
  const options=[];
  const cands=myArr.filter(p=>p!==carrier&&p.playerRef&&p.role!=='GK');

  for(const target of cands){
    const d=dist(carrier.x,carrier.y,target.x,target.y);
    if(d<15) continue; // Çok yakın

    // Pas çizgisi üzerinde rakip var mı?
    const lineClear=!oppArr.some(o=>o.playerRef&&ptLineDist(o.x,o.y,carrier.x,carrier.y,target.x,target.y)<18);

    // Hedef ne kadar açık?
    const targetPressure=oppArr.filter(o=>o.playerRef&&dist(o.x,o.y,target.x,target.y)<35).length;

    // İlerleme kazancı
    const currentProgress=isHome?carrier.x/CW:(CW-carrier.x)/CW;
    const targetProgress=isHome?target.x/CW:(CW-target.x)/CW;
    const progressGain=targetProgress-currentProgress;

    // Gol açısına yakınlık
    const goalAngle=Math.atan2(CH/2-target.y, goalX-target.x);
    const goalDist=dist(target.x,target.y,goalX,CH/2);

    // Hedef oyuncunun kalitesi
    const targetPassing=(target.playerRef.passing||60)/100;
    const targetAttack=(target.playerRef.attack||60)/100;

    // Toplam puan
    let score=0;
    if(lineClear) score+=30;        // Açık pas çizgisi büyük avantaj
    score+=progressGain*25;          // İlerleme
    score-=targetPressure*12;        // Baskı altındaki oyuncu cezası
    score+=targetAttack*15;          // Kaliteli alıcı
    score+=(1-goalDist/CW)*10;      // Kaleye yakınlık
    score-=d>200?15:0;               // Çok uzun pas cezası
    score+=Math.random()*5;          // Gürültü

    // Pas başarı tahmini
    const passerQuality=(carrier.playerRef?.passing||60)/100;
    const distFactor=clamp(1-d/400,0.3,1.0);
    const successProb=lineClear
      ? clamp(passerQuality*distFactor*0.9,0.4,0.95)
      : clamp(passerQuality*distFactor*0.45,0.1,0.60);

    options.push({target, d, lineClear, targetPressure, progressGain, score, successProb});
  }

  // Puana göre sırala
  return options.sort((a,b)=>b.score-a.score);
}

// ── ŞUT DEĞERLENDİR ────────────────────────────────────
function evaluateShot(p, oppArr, isHome, goalX){
  const goalCX=goalX, goalY=CH/2;
  const d=dist(p.x,p.y,goalCX,goalY);
  const progress=isHome?p.x/CW:(CW-p.x)/CW;

  // Açı hesabı
  const angle=Math.abs(Math.atan2(p.y-CH/2, p.x-goalCX));
  const angleFactor=clamp(1-angle/1.6,0.1,1.0);

  // Mesafe faktörü — volta sahası küçük, max 250px
  const distFactor=clamp(1-d/280,0.05,1.0);

  // Savunmacı bloğu
  const blockersInLine=oppArr.filter(o=>o.playerRef&&ptLineDist(o.x,o.y,p.x,p.y,goalCX,goalY)<26).length;
  const blockRisk=clamp(blockersInLine*0.25,0,0.8);

  // GK kalitesi
  const oppGK=oppArr.find(o=>o.role==='GK');
  const gkStrength=oppGK?((oppGK.playerRef?.gk||70)/100):0.7;

  // xG (beklenen gol)
  const atk=(p.playerRef?.attack||60)/100;
  let xg=0.06+distFactor*0.38+angleFactor*0.28+atk*0.12;
  xg*=(1-blockRisk);
  xg*=(1-gkStrength*0.55);
  xg=clamp(xg+randn()*0.02,0.03,0.75);

  // Şut puanı (karar verirken kullanılır)
  const shotScore=progress>0.55?(xg*100-blockersInLine*15):0;

  return {xg, d, angleFactor, distFactor, blockRisk, gkStrength, shotScore, canShoot:progress>0.45};
}

// ══════════════════════════════════════════
// ROL BAZLI KARAR FONKSIYONLARI
// ══════════════════════════════════════════

// 🔴 ST BEYNİ — Şut makinesi, boşa kaçış, fiziksel baskı
function brainST(p, scan, myTac, oppTac, isHome, underPressure, highPressure){
  const {shotEval,passOptions,progress}=scan;

  // Önce şut düşün — ileri bölgedeyse
  if(shotEval.canShoot && !highPressure){
    const shotDesire=0.30+shotEval.xg*0.5+progress*0.20+myTac.riskFactor*0.15;
    if(Math.random()<shotDesire) return {type:'shot'};
  }

  // Baskı altında hızlı pas
  if(highPressure && passOptions.length){
    const safe=passOptions.find(o=>o.lineClear&&o.targetPressure===0);
    if(safe) return {type:'pass',target:safe.target,successProb:safe.successProb};
  }

  // İyi bir pas varsa
  if(passOptions.length){
    const best=passOptions[0];
    const passDesire=0.30+myTac.passBias*0.30+(underPressure?0.20:0);
    if(Math.random()<passDesire && best.score>10)
      return {type:'pass',target:best.target,successProb:best.successProb};
  }

  // Yine şut
  if(shotEval.canShoot) return {type:'shot'};

  // Taşı
  return {type:'carry'};
}

// 🟡 WG BEYNİ — Hız, bireysel, orta, açıl
function brainWG(p, scan, myTac, oppTac, isHome, underPressure, highPressure){
  const {shotEval,passOptions,progress}=scan;
  const dir=isHome?1:-1;

  // Kanatta ilerliyorsa orta
  const onWing=Math.abs(p.y-CH/2)>CH*0.25;
  if(onWing && progress>0.65 && !highPressure){
    const crossDesire=myTac.wingBias*0.50;
    if(Math.random()<crossDesire) return {type:'cross'};
  }

  // Şut açısı iyiyse
  if(shotEval.canShoot && shotEval.angleFactor>0.45 && !highPressure){
    if(Math.random()<0.25+shotEval.xg*0.35) return {type:'shot'};
  }

  // Baskı altında pas
  if(underPressure && passOptions.length){
    const safe=passOptions.find(o=>o.lineClear);
    if(safe) return {type:'pass',target:safe.target,successProb:safe.successProb};
  }

  // İlerleme varsa taşı
  if(!underPressure && progress<0.70) return {type:'carry'};

  // Pas
  if(passOptions.length) return {type:'pass',target:passOptions[0].target,successProb:passOptions[0].successProb};

  return {type:'carry'};
}

// 🟢 AM BEYNİ — Yaratıcı, ara pas, alan görüşü
function brainAM(p, scan, myTac, oppTac, isHome, underPressure, highPressure){
  const {shotEval,passOptions,progress}=scan;

  // İyi bir gizli pas var mı? (ilerleme kazancı yüksek + açık)
  const throughPass=passOptions.find(o=>o.lineClear&&o.progressGain>0.18&&o.targetPressure===0);
  if(throughPass && !highPressure && Math.random()<0.35)
    return {type:'through',target:throughPass.target,successProb:throughPass.successProb};

  // Şut
  if(shotEval.canShoot && !highPressure && Math.random()<0.22+shotEval.xg*0.4)
    return {type:'shot'};

  // Baskı altında hemen pas
  if(highPressure && passOptions.length){
    const safe=passOptions.find(o=>o.lineClear)||passOptions[0];
    return {type:'pass',target:safe.target,successProb:safe.successProb};
  }

  // Tiki taka: kısa pas döngüsü
  if(myTac.passBias>0.7 && passOptions.length){
    const short=passOptions.filter(o=>o.d<120&&o.lineClear);
    if(short.length) return {type:'pass',target:short[0].target,successProb:short[0].successProb};
  }

  // Genel pas
  if(passOptions.length && Math.random()<myTac.passBias*0.7)
    return {type:'pass',target:passOptions[0].target,successProb:passOptions[0].successProb};

  return {type:'carry'};
}

// 🔵 DM BEYNİ — Güvenli pas, alan kapat
function brainDM(p, scan, myTac, oppTac, isHome, underPressure, highPressure){
  const {passOptions,progress}=scan;

  // DM asla riske girmez — önce güvenli pas ara
  const safePasses=passOptions.filter(o=>o.lineClear&&o.targetPressure===0);
  if(safePasses.length)
    return {type:'pass',target:safePasses[0].target,successProb:safePasses[0].successProb};

  // Baskı altında uzun top
  if(highPressure && passOptions.length)
    return {type:'long',target:passOptions[0].target};

  if(passOptions.length)
    return {type:'pass',target:passOptions[0].target,successProb:passOptions[0].successProb};

  // Geri pas (CB/GK'ya)
  return {type:'backpass'};
}

// 🟤 CB/FB BEYNİ — En güvenli seçim her zaman
function brainDefPlayer(p, scan, myTac, oppTac, isHome, underPressure, highPressure){
  const {passOptions}=scan;

  if(highPressure){
    // Panik — hızlı çıkar
    if(passOptions.length) return {type:'long',target:passOptions[0].target};
    return {type:'backpass'};
  }

  const safe=passOptions.find(o=>o.lineClear&&o.targetPressure===0);
  if(safe) return {type:'pass',target:safe.target,successProb:safe.successProb};
  if(passOptions.length) return {type:'pass',target:passOptions[0].target,successProb:passOptions[0].successProb};
  return {type:'backpass'};
}

// ══════════════════════════════════════════
// 🥅 KALECİ BEYNİ
// ══════════════════════════════════════════
function thinkGK(p, myTac, oppTac, myArr, oppArr, isHome){
  const s=G.sim;
  const b=s.ball;
  const br=p.brain;
  const goalX=isHome?GOAL_DEPTH:CW-GOAL_DEPTH;
  const goalLineX=isHome?GOAL_DEPTH*2:CW-GOAL_DEPTH*2;

  // Kaleci topu taşıyorsa — hemen dağıt
  if(b.carrier===p){
    br.state='carry';
    if(br.actionCd<=0){
      const myArr2=myArr.filter(q=>q!==p&&q.playerRef);
      const options=evaluatePassOptions(p,myArr2,oppArr,isHome,isHome?CW:0,isHome?1:-1);
      const safe=options.find(o=>o.lineClear&&o.targetPressure===0);
      const target=safe?safe.target:(options.length?options[0].target:null);
      if(target){
        executeKeeperDistribute(p,target,isHome);
        br.actionCd=rand(0.4,0.8);
      }
    }
    return;
  }

  // Top kaleciye yakınsa ve serbest — topla
  const distToBall=dist(p.x,p.y,b.x,b.y);
  if(b.phase!=='carried'&&distToBall<40){
    p.tx=b.x; p.ty=b.y; br.state='gk_ready'; return;
  }

  // Rakip hücum bölgesinde — pozisyonu ayarla
  const oppWithBall=b.carrier&&oppArr.includes(b.carrier)?b.carrier:null;

  if(oppWithBall){
    // Rakip ataktaysa — gol çizgisinde topun yönüne göre ayna
    const ballY=b.carrier.y;
    const saveX=goalLineX;
    const saveY=clamp(lerp(CH/2,ballY,0.55), GOAL_TOP+10, GOAL_BOT-10);
    p.tx=saveX; p.ty=saveY; br.state='gk_ready';
  } else {
    // Genel pozisyon
    const ballY=b.y||CH/2;
    const idleY=clamp(lerp(CH/2,ballY,0.25), GOAL_TOP+20, GOAL_BOT-20);
    p.tx=goalLineX+( isHome?10:-10 ); p.ty=idleY;
    br.state='position';
  }
}

// Kaleci dağıtımı
function executeKeeperDistribute(keeper, target, isHome){
  const s=G.sim;
  const d=dist(keeper.x,keeper.y,target.x,target.y);
  addLog(`${keeper.playerRef.name.split(' ')[0]} topu dağıtıyor → ${target.playerRef.name.split(' ')[0]}`,'pass');
  const ang=Math.atan2(target.y-keeper.y, target.x-keeper.x);
  const spd=clamp(80+d*0.4,80,160);
  dropBall();
  s.ball.vx=Math.cos(ang)*spd; s.ball.vy=Math.sin(ang)*spd;
  s.ball.phase='traveling'; s.ball.friction=.90;
  target.brain.state='runner'; target.brain.targetTTL=1.0;
  target.tx=target.x+Math.cos(ang)*40; target.ty=target.y+Math.sin(ang)*20;
}

// ══════════════════════════════════════════
// KARAR UYGULAMA
// ══════════════════════════════════════════
function executeDecision(p, decision, scan, myTac, oppTac, myArr, oppArr, isHome){
  const s=G.sim;
  switch(decision.type){
    case 'shot':    doShot(p,scan,oppTac,oppArr,isHome); break;
    case 'pass':    doPass(p,decision,scan,myArr,oppArr,isHome); break;
    case 'cross':   doCross(p,myArr,oppArr,isHome); break;
    case 'through': doThrough(p,decision,scan,myArr,isHome); break;
    case 'long':    doLong(p,decision,myArr,isHome); break;
    case 'backpass':doBackpass(p,myArr,isHome); break;
    case 'carry':   carryMove(p,isHome); break;
  }
}

// ── HAREKET EDERKEN SÜRÜKLEME ──────────────────────────
function carryMove(p, isHome){
  const s=G.sim;
  const dir=isHome?1:-1;
  const spd=(p.playerRef.speed||60)/100;
  // Öne ve biraz rastgele
  p.tx=clamp(p.x+dir*(15+spd*12)+randn()*8, 20, CW-20);
  p.ty=clamp(p.y+randn()*12, 20, CH-20);
  p.brain.targetTTL=0.2+Math.random()*0.15;
}

// ══════════════════════════════════════════
// SAVUNMA BEYNİ
// ══════════════════════════════════════════
function thinkDefender(p, myTac, oppTac, myArr, oppArr, isHome, carrier){
  const s=G.sim;
  const br=p.brain;
  const myDist=dist(p.x,p.y,carrier.x,carrier.y);
  const goalX=isHome?GOAL_DEPTH:CW-GOAL_DEPTH;

  // CB/GK: alan savunması — uzağa gitme
  if(p.role==='CB'||p.role==='FB'){
    if(br.targetTTL<=0){
      // Kapı ile taşıyıcı arasına gir
      const mx=lerp(carrier.x,goalX,0.45)+randn()*18;
      const my=lerp(carrier.y,CH/2,0.30)+randn()*18;
      p.tx=clamp(mx,20,CW-20); p.ty=clamp(my,20,CH-20);
      br.state='mark'; br.targetTTL=rand(0.3,0.5);
    }
    return;
  }

  // DM: press merkezi
  if(p.role==='DM'){
    const pressR=myTac.pressInt>0.6?160:100;
    if(myDist<pressR && !s.tackleCd.has(p.slotId)){
      p.tx=clamp(carrier.x+randn()*8,20,CW-20);
      p.ty=clamp(carrier.y+randn()*8,20,CH-20);
      br.state='press'; br.targetTTL=rand(0.1,0.15);
      tryTackle(p,carrier);
    } else {
      if(br.targetTTL<=0){
        p.tx=lerp(p.fx,carrier.x,0.35)+randn()*20;
        p.ty=lerp(p.fy,carrier.y,0.25)+randn()*20;
        br.state='mark'; br.targetTTL=rand(0.3,0.5);
      }
    }
    return;
  }

  // AM/WG/ST: pres taktike göre
  const pressThresh=myTac.pressInt>0.7?200:myTac.pressInt>0.4?130:80;
  if(myDist<pressThresh && !s.tackleCd.has(p.slotId)){
    p.tx=clamp(carrier.x+randn()*6,20,CW-20);
    p.ty=clamp(carrier.y+randn()*6,20,CH-20);
    br.state='press'; br.targetTTL=rand(0.1,0.2);
    tryTackle(p,carrier);
  } else {
    if(br.targetTTL<=0){
      // Pas çizgilerini kes
      const behind=myArr.filter(q=>q!==p&&q.playerRef);
      if(behind.length){
        const randTarget=behind[0|Math.random()*behind.length];
        const mx=lerp(carrier.x,randTarget.x,0.4)+randn()*16;
        const my=lerp(carrier.y,randTarget.y,0.4)+randn()*16;
        p.tx=clamp(mx,20,CW-20); p.ty=clamp(my,20,CH-20);
      } else {
        p.tx=clamp(p.fx+randn()*30,20,CW-20); p.ty=clamp(p.fy+randn()*30,20,CH-20);
      }
      br.state='mark'; br.targetTTL=rand(0.3,0.5);
    }
  }
}

// ══════════════════════════════════════════
// DESTEK POZİSYONU (TAKIM TOPDA)
// ══════════════════════════════════════════
function thinkOffSupport(p, myTac, myArr, oppArr, isHome, carrier){
  const s=G.sim;
  const br=p.brain;
  if(br.targetTTL>0) return;
  const d=dist(p.x,p.y,carrier.x,carrier.y);
  const dir=isHome?1:-1;
  const goalX=isHome?CW:0;

  // GK rahat pozisyonda beklsin
  if(p.role==='GK'){
    br.targetTTL=rand(0.5,1.0); return;
  }

  // İdeal destek üçgeni — carrier'ın çapraz önünde
  if(d<180){
    const ang=Math.atan2(p.y-carrier.y,p.x-carrier.x)+randn()*0.35;
    const radius=60+Math.random()*50;
    const sx=carrier.x+Math.cos(ang)*radius;
    const sy=carrier.y+Math.sin(ang)*radius;
    p.tx=clamp(sx,20,CW-20); p.ty=clamp(sy,20,CH-20);
    br.state='support';
  } else {
    // Taktik konuma git
    const jitter=ROLES[p.role].roam*0.35;
    p.tx=clamp(p.fx+randn()*jitter,20,CW-20);
    p.ty=clamp(p.fy+randn()*jitter,20,CH-20);
    br.state='position';
  }

  // ST: boşa kaç (run behind)
  if(p.role==='ST' && Math.random()<0.3){
    p.tx=clamp(p.x+dir*(40+Math.random()*40),20,CW-20);
    p.ty=clamp(p.y+randn()*30,20,CH-20);
    br.state='runner';
  }
  br.targetTTL=rand(0.35,0.65);
}

// ══════════════════════════════════════════
// SERBEST TOP
// ══════════════════════════════════════════
function thinkLooseBall(p, myArr, oppArr, isHome){
  const s=G.sim;
  const b=s.ball;
  const br=p.brain;
  const myDist=dist(p.x,p.y,b.x,b.y);

  if(p.role==='GK'){
    if(myDist<60){ p.tx=b.x; p.ty=b.y; br.state='gk_ready'; }
    return;
  }

  if(myDist<120){
    p.tx=b.x+randn()*10; p.ty=b.y+randn()*10; br.state='chase';
  } else if(br.targetTTL<=0){
    const jitter=ROLES[p.role].roam*0.4;
    p.tx=clamp(p.fx+randn()*jitter,20,CW-20);
    p.ty=clamp(p.fy+randn()*jitter,20,CH-20);
    br.state='position'; br.targetTTL=rand(0.5,1.0);
  }
}

// ══════════════════════════════════════════
// MÜCADELE
// ══════════════════════════════════════════
function tryTackle(p, carrier){
  const s=G.sim;
  const d=dist(p.x,p.y,carrier.x,carrier.y);
  if(d>26) return false;
  if(s.tackleCd.has(p.slotId)) return false;

  const defPow=(p.playerRef.defense*.45+p.playerRef.physical*.55);
  const attPow=(carrier.playerRef?.speed*.4+carrier.playerRef?.physical*.35+carrier.playerRef?.passing*.25)||55;
  const myTac=p.team==='home'?TACTICS[G.tactic]:TACTICS[G.opponent.tactic];
  let prob=clamp(0.12+myTac.pressInt*.40+(defPow-attPow)*.0025,.04,.72);
  if(myTac===TACTICS.gegen) prob=clamp(prob+.14,0,.85);
  if(myTac===TACTICS.park)  prob=clamp(prob-.12,0,.72);

  if(Math.random()<prob){
    addLog(`${p.playerRef.name.split(' ')[0]} topu kesti!`,'tackle');
    const ang=Math.atan2(carrier.y-p.y,carrier.x-p.x)+randn()*0.3;
    const force=rand(40,80);
    dropBall();
    s.ball.vx=Math.cos(ang)*force; s.ball.vy=Math.sin(ang)*force;
    s.ball.phase='traveling'; s.ball.friction=.90;
    s.tackleCd.set(p.slotId,rand(1.2,2.0));
    return true;
  }
  return false;
}

// ══════════════════════════════════════════
// EYLEM FONKSİYONLARI
// ══════════════════════════════════════════

// ŞUT
function doShot(p, scan, oppTac, oppArr, isHome){
  const s=G.sim;
  const {shotEval}=scan;
  const goalCX=isHome?CW-GOAL_DEPTH:GOAL_DEPTH;
  const goalY=CH/2+randn()*30;

  if(s.eventCd.has(p.slotId)) return;

  s.sim?.shots; // tetiği sil
  s.shots[isHome?'home':'away']++;
  s.xg[isHome?'home':'away']+=shotEval.xg;

  // Blok
  const blocked=oppArr.some(o=>o.playerRef&&o.role!=='GK'&&ptLineDist(o.x,o.y,p.x,p.y,goalCX,goalY)<22)
    &&Math.random()<0.25+oppTac.defDepth*0.15;
  if(blocked){
    addLog(`${p.playerRef.name.split(' ')[0]}'ın şutu bloklandı!`,'info');
    const ang=Math.atan2(p.y-goalY,p.x-goalCX)+Math.PI+randn()*0.4;
    dropBall(); s.ball.vx=Math.cos(ang)*80; s.ball.vy=Math.sin(ang)*80; s.ball.phase='traveling';
    s.eventCd.set(p.slotId,rand(0.5,1.0)); return;
  }

  // Kaleci kurtarışı
  const oppGK=oppArr.find(o=>o.role==='GK');
  const gkSave=oppGK&&oppGK.playerRef?trySave(oppGK,p,shotEval,goalCX,goalY):false;

  const goal=!gkSave&&Math.random()<shotEval.xg;

  addLog(`${p.playerRef.name.split(' ')[0]} şut! xG:${shotEval.xg.toFixed(2)}${goal?' ⚽ GOL!':gkSave?' — kurtarıldı!':''}`,'shot');

  if(goal){
    s.score[isHome?'home':'away']++;
    updateScore();
    addLog(`⚽ GOL! ${p.playerRef.name} — ${s.score.home}–${s.score.away}`,'goal');
    showGoalAnim(p.playerRef.name);
    dropBall(); s.ball.x=goalCX; s.ball.y=CH/2; s.ball.vx=0; s.ball.vy=0;
    setTimeout(()=>resetAfterGoal(isHome?'away':'home'),1800);
  } else {
    const ang=Math.atan2(goalY-p.y,goalCX-p.x)+randn()*0.5;
    dropBall(); s.ball.vx=Math.cos(ang)*120; s.ball.vy=Math.sin(ang)*120; s.ball.phase='traveling'; s.ball.friction=.87;
    if(gkSave && oppGK){ oppGK.tx=oppGK.fx; oppGK.ty=oppGK.fy; }
  }
  s.eventCd.set(p.slotId,rand(0.6,1.2));
}

// Kaleci kurtarış dene
function trySave(gk, shooter, shotEval, goalCX, goalY){
  const gkRating=(gk.playerRef.gk||70)/100;
  const d=dist(gk.x,gk.y,goalCX,goalY);
  const gkDist=clamp(1-d/80,0.1,1.0);
  // GK top yönüne dön
  gk.tx=clamp(goalCX+(isHome?-10:10),20,CW-20);
  gk.ty=clamp(goalY,GOAL_TOP,GOAL_BOT);
  const saveProb=clamp(gkRating*0.6*gkDist+0.15,.10,.80);
  return Math.random()<saveProb;
}

// PAS
function doPass(p, decision, scan, myArr, oppArr, isHome){
  const s=G.sim;
  const target=decision.target;
  if(!target||!target.playerRef) return;
  if(s.eventCd.has(p.slotId)) return;

  const d=dist(p.x,p.y,target.x,target.y);
  const successProb=decision.successProb??0.75;
  const success=Math.random()<successProb;

  if(!success){
    // Pas başarısız — top kayıyor
    addLog(`${p.playerRef.name.split(' ')[0]}'ın pası kayıp!`,'tackle');
    const ang=Math.atan2(target.y-p.y,target.x-p.x)+randn()*0.6;
    dropBall(); s.ball.vx=Math.cos(ang)*rand(40,70); s.ball.vy=Math.sin(ang)*rand(40,70);
    s.ball.phase='traveling'; s.ball.friction=.90;
    s.eventCd.set(p.slotId,rand(0.4,0.8)); return;
  }

  // Pas başarılı — ama rakip keser mi?
  const oppInLine=oppArr.filter(o=>o.playerRef&&ptLineDist(o.x,o.y,p.x,p.y,target.x,target.y)<20);
  if(oppInLine.length){
    const interceptor=oppInLine[0];
    const interProb=clamp(0.25-(successProb-0.5)*0.4,.05,.50);
    if(Math.random()<interProb){
      addLog(`${interceptor.playerRef.name.split(' ')[0]} pası kesti!`,'tackle');
      const mx=lerp(p.x,target.x,.45)+randn()*12, my=lerp(p.y,target.y,.45)+randn()*12;
      dropBall(); s.ball.x=mx; s.ball.y=my;
      const ang=Math.atan2(interceptor.y-my,interceptor.x-mx);
      s.ball.vx=Math.cos(ang)*60; s.ball.vy=Math.sin(ang)*60; s.ball.phase='traveling';
      s.eventCd.set(p.slotId,rand(0.4,0.8)); return;
    }
  }

  addLog(`${p.playerRef.name.split(' ')[0]} → ${target.playerRef.name.split(' ')[0]}`,'pass');
  const ang=Math.atan2(target.y-p.y,target.x-p.x);
  const spd=clamp(70+d*0.25,70,150);
  dropBall(); s.ball.vx=Math.cos(ang)*spd; s.ball.vy=Math.sin(ang)*spd;
  s.ball.phase='traveling'; s.ball.friction=.91;
  target.brain.state='runner'; target.brain.targetTTL=0.6;
  target.tx=target.x+Math.cos(ang)*25; target.ty=target.y+Math.sin(ang)*15;
  s.eventCd.set(p.slotId,rand(0.4,0.7));
}

// ORTA
function doCross(p, myArr, oppArr, isHome){
  const s=G.sim;
  if(s.eventCd.has(p.slotId)) return;
  const targets=myArr.filter(q=>q!==p&&q.playerRef&&['ST','AM'].includes(q.role));
  if(!targets.length){return;}
  const target=targets[0|Math.random()*targets.length];
  addLog(`${p.playerRef.name.split(' ')[0]} orta!`,'pass');
  const goalX=isHome?CW-GOAL_DEPTH:GOAL_DEPTH;
  const landX=lerp(target.x,goalX,.55)+randn()*20;
  const landY=clamp(target.y+randn()*35,GOAL_TOP-15,GOAL_BOT+15);
  const ang=Math.atan2(landY-p.y,landX-p.x);
  dropBall(); s.ball.vx=Math.cos(ang)*110; s.ball.vy=Math.sin(ang)*110;
  s.ball.phase='traveling'; s.ball.friction=.91;
  target.brain.state='runner'; target.brain.targetTTL=1.1;
  target.tx=landX; target.ty=landY;
  s.eventCd.set(p.slotId,rand(0.5,1.0));
}

// ARA PAS
function doThrough(p, decision, scan, myArr, isHome){
  const s=G.sim;
  if(s.eventCd.has(p.slotId)) return;
  const target=decision.target||(myArr.filter(q=>q!==p&&q.playerRef&&['ST','WG'].includes(q.role))[0]);
  if(!target) return;
  const dir=isHome?1:-1;
  addLog(`${p.playerRef.name.split(' ')[0]} ara pası!`,'pass');
  const leadX=clamp(target.x+dir*55,20,CW-20);
  const leadY=clamp(target.y+randn()*20,20,CH-20);
  const ang=Math.atan2(leadY-p.y,leadX-p.x);
  dropBall(); s.ball.vx=Math.cos(ang)*130; s.ball.vy=Math.sin(ang)*130;
  s.ball.phase='traveling'; s.ball.friction=.90;
  target.brain.state='runner'; target.brain.targetTTL=1.2;
  target.tx=leadX; target.ty=leadY;
  G.sim.counterTimer=3.0;
  s.eventCd.set(p.slotId,rand(0.5,0.9));
}

// UZUN TOP
function doLong(p, decision, myArr, isHome){
  const s=G.sim;
  if(s.eventCd.has(p.slotId)) return;
  const dir=isHome?1:-1;
  const targets=myArr.filter(q=>q!==p&&q.playerRef&&['ST','WG','AM'].includes(q.role));
  if(!targets.length) return;
  const target=decision.target||targets[0|Math.random()*targets.length];
  addLog(`${p.playerRef.name.split(' ')[0]} uzun top!`,'pass');
  const landX=clamp(target.x+dir*(70+Math.random()*50),20,CW-20);
  const landY=clamp(target.y+randn()*40,20,CH-20);
  const ang=Math.atan2(landY-p.y,landX-p.x);
  dropBall(); s.ball.vx=Math.cos(ang)*150; s.ball.vy=Math.sin(ang)*150;
  s.ball.phase='traveling'; s.ball.friction=.88;
  target.brain.state='runner'; target.brain.targetTTL=1.4; target.tx=landX; target.ty=landY;
  G.sim.counterTimer=3.5;
  s.eventCd.set(p.slotId,rand(0.6,1.0));
}

// GERİ PAS (CB/GK'ya)
function doBackpass(p, myArr, isHome){
  const s=G.sim;
  if(s.eventCd.has(p.slotId)) return;
  const dir=isHome?-1:1;
  const safe=myArr.filter(q=>q!==p&&q.playerRef&&(q.role==='CB'||q.role==='GK'||q.role==='DM'));
  if(!safe.length) return;
  const target=safe[0];
  addLog(`${p.playerRef.name.split(' ')[0]} geri pas → ${target.playerRef.name.split(' ')[0]}`,'pass');
  const ang=Math.atan2(target.y-p.y,target.x-p.x);
  const spd=clamp(60+dist(p.x,p.y,target.x,target.y)*0.3,60,120);
  dropBall(); s.ball.vx=Math.cos(ang)*spd; s.ball.vy=Math.sin(ang)*spd;
  s.ball.phase='traveling'; s.ball.friction=.91;
  s.eventCd.set(p.slotId,rand(0.4,0.7));
}

// ── GOL SONRASI ───────────────────────────────────────────
function resetAfterGoal(nextTeam){
  const s=G.sim;
  for(const p of [...s.home,...s.away]){
    p.vx=0; p.vy=0; p.tx=p.fx; p.ty=p.fy; p.hasBall=false;
    p.brain.state='position'; p.brain.targetTTL=0; p.brain.actionCd=0;
  }
  s.ball.carrier=null; s.ball.phase='loose'; s.ball.lastKicker=null;
  s.eventCd.clear(); s.tackleCd.clear();
  assignKickoff(nextTeam);
}

// ══════════════════════════════════════════
// FİZİK & HAREKET
// ══════════════════════════════════════════
function updateAnchors(arr, tac, team){
  const s=G.sim;
  const isHome=team==='home';
  const attacking=s.ball.carrier&&(isHome?s.home:s.away).includes(s.ball.carrier);
  const homeSlots=FORMATIONS[G.formation];

  for(const p of arr){
    let ax,ay;
    if(isHome){
      const sl=homeSlots.find(s2=>s2.id===p.slotId);
      if(sl){ax=sl.xp*CW*0.84+20;ay=sl.yp*CH;}else{ax=CW/2;ay=CH/2;}
    } else {
      const i=homeSlots.findIndex(s2=>'A'+s2.id===p.slotId);
      if(i>=0){ax=CW-(homeSlots[i].xp*CW*0.84+20);ay=homeSlots[i].yp*CH;}else{ax=CW/2;ay=CH/2;}
    }
    const dir=isHome?1:-1;
    let advance=tac.lineH*110;
    if(attacking){
      if(p.role==='ST') advance+=38;
      else if(p.role==='AM') advance+=26;
      else if(p.role==='WG') advance+=20;
    } else {
      advance-=tac.defDepth*28;
      if(p.role==='CB') advance-=22;
      else if(p.role==='FB') advance-=16;
      else if(p.role==='DM') advance-=14;
    }
    if(p.role==='GK'){ advance=0; }
    if(p.role==='WG'&&tac.wingBias>0.6){
      const wp=(tac.wingBias-0.6)*70;
      ay=ay<CH/2?Math.max(20,ay-wp):Math.min(CH-20,ay+wp);
    }
    if(tac.busFactor>0.3&&['CB','FB','DM'].includes(p.role)) advance-=tac.busFactor*38;
    p.fx=clamp(ax+dir*advance,20,CW-20);
    p.fy=clamp(ay,20,CH-20);
  }
}

function movePlayer(p,dt){
  const dx=p.tx-p.x, dy=p.ty-p.y, d=Math.hypot(dx,dy);
  const spd=(p.playerRef?.speed||60)/100;
  const stam=clamp((p.stamina||100)/100,0.35,1.0);
  const isGK=p.role==='GK';

  let maxSpd;
  if(isGK) maxSpd=100+spd*60;
  else if(p.brain.state==='chase'||p.brain.state==='runner'||p.brain.state==='press') maxSpd=160+spd*115;
  else maxSpd=90+spd*60;
  maxSpd*=stam;

  if(d>0.5){
    const accel=maxSpd*6*dt;
    p.vx=lerp(p.vx,(dx/d)*maxSpd,.38);
    p.vy=lerp(p.vy,(dy/d)*maxSpd,.38);
  } else {
    p.vx*=0.80; p.vy*=0.80;
  }
  const spd2=Math.hypot(p.vx,p.vy);
  if(spd2>maxSpd){p.vx=p.vx/spd2*maxSpd;p.vy=p.vy/spd2*maxSpd;}
  p.x=clamp(p.x+p.vx*dt,5,CW-5);
  p.y=clamp(p.y+p.vy*dt,5,CH-5);
  if(G.sim.ball.carrier===p){G.sim.ball.x=p.x;G.sim.ball.y=p.y;}
}

function separatePlayers(all){
  for(let i=0;i<all.length;i++){
    const a=all[i];
    for(let j=i+1;j<all.length;j++){
      const b=all[j];
      const dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy);
      const minD=a.team===b.team?36:28;
      if(d<minD&&d>0){
        const push=(minD-d)*0.28;
        a.x+=(dx/d)*push;a.y+=(dy/d)*push;
        b.x-=(dx/d)*push;b.y-=(dy/d)*push;
      }
    }
  }
}

function updateBallPhysics(dt){
  const b=G.sim.ball;
  if(b.phase==='carried') return;
  b.x+=b.vx*dt; b.y+=b.vy*dt;
  const fri=Math.pow(b.friction,dt*60);
  b.vx*=fri; b.vy*=fri;
  if(b.x<10){b.vx=Math.abs(b.vx)*0.65;b.x=10;}
  if(b.x>CW-10){b.vx=-Math.abs(b.vx)*0.65;b.x=CW-10;}
  if(b.y<10){b.vy=Math.abs(b.vy)*0.65;b.y=10;}
  if(b.y>CH-10){b.vy=-Math.abs(b.vy)*0.65;b.y=CH-10;}
  if(Math.hypot(b.vx,b.vy)<5) b.phase='loose';
}

function checkPickup(){
  const b=G.sim.ball;
  if(b.phase==='carried') return;
  const all=[...G.sim.home,...G.sim.away].filter(p=>p.playerRef&&p!==b.lastKicker);
  all.sort((a,b2)=>dist(a.x,a.y,b.x,b.y)-dist(b2.x,b2.y,b.x,b.y));
  for(const p of all.slice(0,4)){
    const d=dist(p.x,p.y,b.x,b.y);
    if(d<20){
      pickUp(p);
      const tac=p.team==='home'?TACTICS[G.tactic]:TACTICS[G.opponent.tactic];
      if(tac.counterTrig>0.75){
        const prog=p.team==='home'?p.x/CW:(CW-p.x)/CW;
        if(prog<0.38){G.sim.counterTimer=3.5;addLog('Kontra fırsatı!','info');}
      }
      break;
    }
  }
}

function doInterchange(){
  for(const arr of [G.sim.home,G.sim.away]){
    const am=arr.find(p=>p.role==='AM');
    const wgs=arr.filter(p=>p.role==='WG');
    if(am&&wgs.length){
      const w=wgs[0|Math.random()*wgs.length];
      [am.fx,w.fx]=[w.fx+randn()*14,am.fx+randn()*14];
      [am.fy,w.fy]=[w.fy+randn()*14,am.fy+randn()*14];
    }
  }
}

function staminaTick(dt,homeTac,awayTac){
  const decay=(p,tac)=>{
    let d=0.18*tac.tempo;
    d+=tac.pressInt*.12;
    if(p.brain.state==='press'||p.brain.state==='runner'||p.brain.state==='chase') d+=.22;
    p.stamina=Math.max(0,p.stamina-d*dt*100);
  };
  G.sim.home.forEach(p=>decay(p,homeTac));
  G.sim.away.forEach(p=>decay(p,awayTac));
}

// ═══════════════════════════════════════════════════════════════════
// RENDER
// ═══════════════════════════════════════════════════════════════════
function drawField(){
  ctx.clearRect(0,0,CW,CH);
  for(let i=0;i<6;i++){
    ctx.fillStyle=i%2?'#1a4e1a':'#1d5620';
    ctx.fillRect(i*(CW/6),0,CW/6,CH);
  }
  ctx.strokeStyle='rgba(255,255,255,0.65)'; ctx.lineWidth=2;
  ctx.strokeRect(6,6,CW-12,CH-12);
  ctx.beginPath();ctx.moveTo(CW/2,6);ctx.lineTo(CW/2,CH-6);ctx.stroke();
  ctx.beginPath();ctx.arc(CW/2,CH/2,56,0,Math.PI*2);ctx.stroke();
  ctx.fillStyle='rgba(255,255,255,.6)';
  ctx.beginPath();ctx.arc(CW/2,CH/2,3,0,Math.PI*2);ctx.fill();
  // Kale alanları
  ctx.strokeStyle='rgba(255,255,255,0.55)';
  ctx.strokeRect(6,CH*.26,56,CH*.48);
  ctx.strokeRect(6,CH*.355,24,CH*.29);
  ctx.strokeRect(CW-62,CH*.26,56,CH*.48);
  ctx.strokeRect(CW-30,CH*.355,24,CH*.29);
  // Kale direkleri
  ctx.strokeStyle='rgba(255,255,255,0.9)'; ctx.lineWidth=4;
  ctx.beginPath();ctx.moveTo(6,GOAL_TOP);ctx.lineTo(6,GOAL_BOT);ctx.stroke();
  ctx.beginPath();ctx.moveTo(CW-6,GOAL_TOP);ctx.lineTo(CW-6,GOAL_BOT);ctx.stroke();
  ctx.lineWidth=1.5;
}

function drawFrame(){
  drawField();
  drawBall();
  for(const p of G.sim.away) drawPlayer(p);
  for(const p of G.sim.home) drawPlayer(p);
}

function drawPlayer(p){
  if(!p.playerRef) return;
  const x=p.rx, y=p.ry;
  const isHome=p.team==='home';
  const isCarrier=G.sim.ball.carrier===p;
  const isGK=p.role==='GK';
  const stam=clamp((p.stamina||100)/100,0,1);

  // Gölge
  ctx.fillStyle='rgba(0,0,0,0.25)';
  ctx.beginPath();ctx.ellipse(x,y+14,10,4,0,0,Math.PI*2);ctx.fill();

  // AI durum rengi hafif halka
  const stateColor={
    chase:'rgba(251,191,36,0.4)',
    press:'rgba(248,113,113,0.5)',
    runner:'rgba(74,222,128,0.4)',
    support:'rgba(96,165,250,0.3)',
    gk_ready:'rgba(200,200,255,0.4)',
  }[p.brain.state]||null;
  if(stateColor){
    ctx.strokeStyle=stateColor; ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(x,y,22,0,Math.PI*2);ctx.stroke();
  }

  // Gövde
  let fillColor=isHome?'#2563eb':'#dc2626';
  if(isGK) fillColor=isHome?'#f59e0b':'#7c3aed';
  ctx.fillStyle=fillColor;
  ctx.beginPath();ctx.arc(x,y,isGK?14:13,0,Math.PI*2);ctx.fill();

  // Stamina ark
  const stAngle=-Math.PI/2;
  ctx.strokeStyle=stam>.5?'rgba(74,222,128,0.75)':stam>.25?'rgba(251,191,36,0.75)':'rgba(248,113,113,0.75)';
  ctx.lineWidth=2.5;
  ctx.beginPath();ctx.arc(x,y,isGK?16:15,stAngle,stAngle+stam*Math.PI*2);ctx.stroke();

  // Taşıyıcı halkası
  if(isCarrier){
    ctx.strokeStyle='rgba(255,255,255,0.95)';ctx.lineWidth=2.5;
    ctx.beginPath();ctx.arc(x,y,20,0,Math.PI*2);ctx.stroke();
  }

  // Rol yazısı
  ctx.fillStyle='#fff';
  ctx.font=`bold 9px 'Barlow Condensed',sans-serif`;
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(p.role,x,y);

  // İsim
  ctx.fillStyle='rgba(255,255,255,0.88)';
  ctx.font=`10px 'Barlow Condensed',sans-serif`;
  ctx.fillText(p.playerRef.name.split(' ')[0],x,y-24);

  ctx.lineWidth=1;
}

function drawBall(){
  const b=G.sim.ball;
  const spd=Math.hypot(b.vx,b.vy);
  if(spd>25){
    const g=ctx.createRadialGradient(b.x,b.y,0,b.x,b.y,10+spd*.025);
    g.addColorStop(0,'rgba(255,255,255,0.35)');g.addColorStop(1,'transparent');
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(b.x,b.y,10+spd*.025,0,Math.PI*2);ctx.fill();
    // Hareket izi
    const trail=Math.min(spd/200,1);
    ctx.strokeStyle=`rgba(255,255,255,${trail*0.2})`;ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-b.vx*.06,b.y-b.vy*.06);ctx.stroke();
  }
  ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(b.x,b.y,6,0,Math.PI*2);ctx.fill();
  ctx.strokeStyle='#222';ctx.lineWidth=1;ctx.beginPath();ctx.arc(b.x,b.y,6,0,Math.PI*2);ctx.stroke();
  for(let i=0;i<5;i++){
    const a=i/5*Math.PI*2;
    ctx.fillStyle='rgba(0,0,0,0.28)';
    ctx.beginPath();ctx.arc(b.x+Math.cos(a)*3,b.y+Math.sin(a)*3,1.2,0,Math.PI*2);ctx.fill();
  }
}

// ── İstatistikler ────────────────────────────────────────
function updateMatchStats(){
  const s=G.sim;
  if(s.ball.carrier) s.possFrames[s.ball.carrier.team]++;
  const total=s.possFrames.home+s.possFrames.away+1;
  const ph=Math.round(s.possFrames.home/total*100);
  const hp=$('#statPosHome');if(hp)hp.textContent=ph;
  const ap=$('#statPosAway');if(ap)ap.textContent=100-ph;
  const mbb=$('#posBar');if(mbb){const f=mbb.querySelector('.mstat-bar-home');if(f)f.style.width=ph+'%';}
  const shH=$('#statShotsHome');if(shH)shH.textContent=s.shots.home;
  const shA=$('#statShotsAway');if(shA)shA.textContent=s.shots.away;
  const xgH=$('#statXgHome');if(xgH)xgH.textContent=s.xg.home.toFixed(1);
  const xgA=$('#statXgAway');if(xgA)xgA.textContent=s.xg.away.toFixed(1);
}
function updateScore(){
  const s=G.sim.score;
  $('#score').textContent=`${s.home} — ${s.away}`;
}
function showGoalAnim(scorer){
  const ov=$('#goalOverlay'),sub=$('#goalSub');
  if(!ov)return;
  if(sub)sub.textContent=`${scorer} · ${G.sim.score.home}–${G.sim.score.away}`;
  ov.classList.add('show');
  setTimeout(()=>ov.classList.remove('show'),1700);
}
function addLog(text,type='info'){
  const log=$('#matchLog');if(!log)return;
  const el=document.createElement('div');
  el.className=`log-entry log-${type}`;
  el.innerHTML=`<span class="log-min">${G.sim.minute}'</span><span class="log-text">${text}</span>`;
  log.prepend(el);
  while(log.children.length>80)log.removeChild(log.lastChild);
}

// ── Başlat ───────────────────────────────────────────────
init();