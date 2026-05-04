// ======================================================
// VOLTA MENEJERİ v2 — app.js
// Gerçekçi fizik motoru, taktik AI, momentum sistemi
// ======================================================

// ── Sabitler & Yardımcılar ──────────────────────────────
const $ = s => document.querySelector(s);
const $$ = s => document.querySelectorAll(s);
const LS = { roster:'vmm2_roster', formation:'vmm2_formation', lineup:'vmm2_lineup', tactic:'vmm2_tactic', week:'vmm2_week' };

const clamp = (v,a,b) => Math.max(a, Math.min(b, v));
const lerp  = (a,b,t) => a + (b-a)*t;
const dist  = (x1,y1,x2,y2) => Math.hypot(x1-x2, y1-y2);
const randn = () => (Math.random()+Math.random()+Math.random()+Math.random()-2);
const shuffle = a => { for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];} return a; };
function ptLineDist(px,py,x1,y1,x2,y2){
  const dx=x2-x1, dy=y2-y1, len2=dx*dx+dy*dy;
  if(!len2) return dist(px,py,x1,y1);
  const t=clamp(((px-x1)*dx+(py-y1)*dy)/len2,0,1);
  return dist(px,py, x1+t*dx, y1+t*dy);
}
function overallRating(p){
  return Math.round((p.attack+p.defense+p.speed+p.physical+p.passing)/5);
}
function ovrClass(ovr){ return ovr>=82?'ovr-elite':ovr>=72?'ovr-good':ovr>=60?'ovr-avg':'ovr-weak'; }

// ── Roller ──────────────────────────────────────────────
const ROLES = {
  WG:{ label:'WG', weights:{speed:.5,attack:.5},         roam:115, chaseW:.50, spacing:44, label_tr:'Kanat'       },
  ST:{ label:'ST', weights:{attack:.6,physical:.4},       roam:100, chaseW:.70, spacing:46, label_tr:'Forvet'      },
  DM:{ label:'DM', weights:{defense:.6,passing:.4},       roam:88,  chaseW:.45, spacing:40, label_tr:'Ön Libero'   },
  AM:{ label:'AM', weights:{attack:.5,passing:.5},        roam:105, chaseW:.65, spacing:44, label_tr:'Ofansif Orta'},
  CB:{ label:'CB', weights:{defense:.6,physical:.4},      roam:68,  chaseW:.30, spacing:38, label_tr:'Stoper'      },
  FB:{ label:'FB', weights:{speed:.4,defense:.6},         roam:82,  chaseW:.40, spacing:40, label_tr:'Bek'         },
};

// ── Dizilişler ──────────────────────────────────────────
const FORMATIONS = {
  '1-2-1':[
    {id:'S1',role:'CB', xp:.15, yp:.50},
    {id:'S2',role:'DM', xp:.34, yp:.38},
    {id:'S3',role:'AM', xp:.52, yp:.62},
    {id:'S4',role:'WG', xp:.64, yp:.28},
    {id:'S5',role:'ST', xp:.80, yp:.50},
  ],
  '2-1-1':[
    {id:'S1',role:'CB', xp:.14, yp:.33},
    {id:'S2',role:'FB', xp:.14, yp:.67},
    {id:'S3',role:'AM', xp:.46, yp:.50},
    {id:'S4',role:'WG', xp:.64, yp:.32},
    {id:'S5',role:'ST', xp:.80, yp:.55},
  ],
  '1-1-2':[
    {id:'S1',role:'CB', xp:.15, yp:.50},
    {id:'S2',role:'DM', xp:.34, yp:.50},
    {id:'S3',role:'WG', xp:.54, yp:.27},
    {id:'S4',role:'WG', xp:.54, yp:.73},
    {id:'S5',role:'ST', xp:.80, yp:.50},
  ],
  '2-2-0':[
    {id:'S1',role:'CB', xp:.14, yp:.33},
    {id:'S2',role:'CB', xp:.14, yp:.67},
    {id:'S3',role:'DM', xp:.40, yp:.38},
    {id:'S4',role:'AM', xp:.60, yp:.62},
    {id:'S5',role:'ST', xp:.80, yp:.50},
  ],
};

// ── Taktikler ────────────────────────────────────────────
const TACTICS = {
  tiki_taka:{
    name:'Tiki Taka', key:'passing', name_tr:'Tiki Taka',
    passBias:.88, wingBias:.30, pressInt:.50, lineH:.18,
    counterTrig:.22, defDepth:.42, riskFactor:.30, tempo:1.20, busFactor:.0,
    chaseTight:.60, supportComp:.80,
    desc:'Kısa pas üçgenleri, top kontrolü, kompakt alan',
  },
  wings:{
    name:'Wings', key:'speed', name_tr:'Kanat Oyunu',
    passBias:.58, wingBias:.95, pressInt:.55, lineH:.28,
    counterTrig:.35, defDepth:.48, riskFactor:.45, tempo:1.22, busFactor:.0,
    chaseTight:.52, supportComp:.52,
    desc:'Kanatları kullan, derin koş, orta yap',
  },
  counter:{
    name:'Counter', key:'attack', name_tr:'Kontra Atak',
    passBias:.48, wingBias:.58, pressInt:.38, lineH:-.05,
    counterTrig:.90, defDepth:.72, riskFactor:.55, tempo:1.35, busFactor:.0,
    chaseTight:.48, supportComp:.48,
    desc:'Derinde bekle, topu kapınca hızlı çık',
  },
  gegen:{
    name:'Gegen Press', key:'physical', name_tr:'Gegen Pres',
    passBias:.52, wingBias:.52, pressInt:.95, lineH:.38,
    counterTrig:.55, defDepth:.30, riskFactor:.78, tempo:1.55, busFactor:.0,
    chaseTight:.85, supportComp:.58,
    desc:'Önde yoğun baskı, hızlı top kazanma',
  },
  park:{
    name:'Park the Bus', key:'defense', name_tr:'Otobüs Park',
    passBias:.42, wingBias:.28, pressInt:.18, lineH:-.22,
    counterTrig:.28, defDepth:.96, riskFactor:.18, tempo:.88, busFactor:.55,
    chaseTight:.42, supportComp:.88,
    desc:'Derin blok, şut açısı kapat, bekle',
  },
};

// ── Canvas Boyutları ─────────────────────────────────────
const CW = 900, CH = 540;
const GOAL_W = CH * 0.25;        // kale eni (pixel)
const GOAL_TOP = (CH - GOAL_W) / 2;
const GOAL_BOT = GOAL_TOP + GOAL_W;

// ── Global State ─────────────────────────────────────────
const G = {
  players: [],
  clubRoster: new Set(),
  formation: '1-2-1',
  lineup: {},           // {slotId: playerId}
  tactic: 'tiki_taka',
  week: 1,
  budget: 2_500_000,
  opponent: { name:'Sokak Yıldızları', lineup:[], tactic:'counter', adaptTimer:0 },
  sim: {
    running:false, paused:false,
    minute:0, maxMin:90,
    score:{ home:0, away:0 },
    xg:{ home:0, away:0 },
    shots:{ home:0, away:0 },
    possession:{ home:50, away:50 },
    possFrame:{ home:0, away:0 },
    speed:1,
    // top fiziği
    ball:{ x:CW*.28, y:CH/2, vx:0, vy:0, friction:.92, carrier:null, phase:'loose' },
    // oyuncular
    home:[], away:[],
    // zamanlayıcılar
    logicHz: 60,            // mantık adım/sn
    lastTs:0, accum:0,
    minuteAccum:0, minuteMs:700,
    counterTimer:0,
    tackleCooldowns: new Map(),
    interchangeCd: 0,
    lastGoalTime: -30,
  },
  stats: {
    homeShots:0, awayShots:0,
    homeXG:0, awayXG:0,
    homePoss:0, awayPoss:0,
  },
};

// ═══════════════════════════════════════════════════════════
// BAŞLATMA
// ═══════════════════════════════════════════════════════════
async function init(){
  await loadPlayers();
  loadStorage();
  bindUI();
  renderAll();
  setupCanvas();
}

async function loadPlayers(){
  const res = await fetch('./db/players.json');
  G.players = (await res.json()).map(p=>({...p,
    attack:+p.attack, defense:+p.defense, speed:+p.speed,
    physical:+p.physical, passing:+p.passing
  }));
}

function loadStorage(){
  const r = localStorage.getItem(LS.roster);
  if(r){ G.clubRoster = new Set(JSON.parse(r)); }
  else { const ids=G.players.map(p=>p.id); shuffle(ids); G.clubRoster=new Set(ids.slice(0,12)); saveRoster(); }

  const f=localStorage.getItem(LS.formation); if(f&&FORMATIONS[f]) G.formation=f;
  const l=localStorage.getItem(LS.lineup); if(l){try{G.lineup=JSON.parse(l);}catch{G.lineup={};}}
  const t=localStorage.getItem(LS.tactic); if(t&&TACTICS[t]) G.tactic=t;
  const w=localStorage.getItem(LS.week); if(w) G.week=+w;

  buildOpponent(true);
}

const saveRoster    = ()=>localStorage.setItem(LS.roster,    JSON.stringify([...G.clubRoster]));
const saveFormation = ()=>localStorage.setItem(LS.formation, G.formation);
const saveLineup    = ()=>localStorage.setItem(LS.lineup,    JSON.stringify(G.lineup));
const saveTactic    = ()=>localStorage.setItem(LS.tactic,    G.tactic);
const saveWeek      = ()=>localStorage.setItem(LS.week,      G.week);

// ── Rakip ────────────────────────────────────────────────
function buildOpponent(onInit=false){
  let pool = G.players.filter(p=>!G.clubRoster.has(p.id));
  if(pool.length<5) pool=[...G.players];
  shuffle(pool);
  const pattern = FORMATIONS[G.formation].map(s=>s.role);
  const lineup=[];
  for(const role of pattern){
    let idx=pool.findIndex(p=>p.pref===role); if(idx===-1) idx=0;
    lineup.push({role,player:pool[idx]}); pool.splice(idx,1);
  }
  G.opponent.lineup=lineup;
  const keys=Object.keys(TACTICS);
  G.opponent.tactic=keys[Math.floor(Math.random()*keys.length)];
  G.opponent.name=['Sokak Yıldızları','Beton Duvar','Fırtına FC','Küçük Ajax','Volta Mafia'][Math.floor(Math.random()*5)];
  G.opponent.adaptTimer=0;
  if(!onInit) addLog(`Rakip: ${G.opponent.name} · ${TACTICS[G.opponent.tactic].name_tr}`, 'info');
  updateScoreBar();
}

// ── Rakip taktik adaptasyonu ─────────────────────────────
function opponentAdapt(){
  if(G.sim.minute<10) return;
  G.opponent.adaptTimer -= G.sim.logicHz;
  if(G.opponent.adaptTimer>0) return;
  const losing = G.sim.score.away < G.sim.score.home;
  const leading= G.sim.score.away > G.sim.score.home;
  const keys = losing?['gegen','wings','counter']: leading?['park','tiki_taka']:Object.keys(TACTICS);
  const pick = keys[Math.floor(Math.random()*keys.length)];
  if(pick!==G.opponent.tactic){
    G.opponent.tactic=pick;
    addLog(`Rakip taktik değişti: ${TACTICS[pick].name_tr}`, 'info');
  }
  G.opponent.adaptTimer = (30+Math.random()*30)*G.sim.logicHz;
  updateScoreBar();
}

// ═══════════════════════════════════════════════════════════
// UI BINDING
// ═══════════════════════════════════════════════════════════
function bindUI(){
  // Nav
  $$('.nav-btn').forEach(btn=>{
    btn.addEventListener('click',()=>{
      $$('.nav-btn').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      $$('.page').forEach(p=>p.classList.remove('active'));
      $(`#page-${btn.dataset.page}`).classList.add('active');
    });
  });
  $('#goNextMatch')?.addEventListener('click',()=>{
    $$('.nav-btn').forEach(b=>b.classList.remove('active'));
    $('[data-page="mac"]').classList.add('active');
    $$('.page').forEach(p=>p.classList.remove('active'));
    $('#page-mac').classList.add('active');
  });

  // Diziliş
  $('#formationBtns')?.addEventListener('click', e=>{
    const btn=e.target.closest('.fmn-btn'); if(!btn) return;
    G.formation=btn.dataset.f; saveFormation();
    $$('.fmn-btn').forEach(b=>b.classList.remove('active'));
    btn.classList.add('active');
    // geçersiz lineup slotları temizle
    const valid=new Set(FORMATIONS[G.formation].map(s=>s.id));
    for(const k of Object.keys(G.lineup)) if(!valid.has(k)) delete G.lineup[k];
    saveLineup(); renderTaktik(); updateFitUI();
  });

  // Taktik
  $('#tacticCards')?.addEventListener('click', e=>{
    const card=e.target.closest('.tactic-card'); if(!card) return;
    G.tactic=card.dataset.t; saveTactic();
    $$('.tactic-card').forEach(c=>c.classList.remove('active'));
    card.classList.add('active');
    updateFitUI();
  });

  // Transfer filtreler
  $('#searchInput')?.addEventListener('input', renderTransfer);
  $('#roleFilter')?.addEventListener('change', renderTransfer);
  $('#sortFilter')?.addEventListener('change', renderTransfer);

  // Maç kontrol
  $('#startMatch')?.addEventListener('click', startMatch);
  $('#pauseMatch')?.addEventListener('click', pauseMatch);
  $('#resetMatch')?.addEventListener('click', ()=>resetMatch(true));

  // Hız butonları
  $$('.spd-btn').forEach(btn=>{
    btn.addEventListener('click',()=>{
      $$('.spd-btn').forEach(b=>b.classList.remove('active'));
      btn.classList.add('active');
      G.sim.speed=+btn.dataset.s;
    });
  });
}

// ── Aktif taktik card'ı senkronize et ────────────────────
function syncTacticCards(){
  $$('.tactic-card').forEach(c=>c.classList.toggle('active', c.dataset.t===G.tactic));
  $$('.fmn-btn').forEach(b=>b.classList.toggle('active', b.dataset.f===G.formation));
}

// ─────────────────────────────────────────────────────────
// RENDER HEPSİ
// ─────────────────────────────────────────────────────────
function renderAll(){ syncTacticCards(); renderTaktik(); renderTransfer(); renderLineups(); updateFitUI(); updateScoreBar(); }

// ═══════════════════════════════════════════════════════════
// TAKTİK SAYFASI
// ═══════════════════════════════════════════════════════════
function renderTaktik(){
  renderPitchSlots();
  renderBench();
  renderSquadInfo();
}

function renderPitchSlots(){
  const container=$('#pitchSlots'); if(!container) return;
  container.innerHTML='';
  for(const slot of FORMATIONS[G.formation]){
    const pid=G.lineup[slot.id];
    const player=pid ? G.players.find(p=>p.id===pid) : null;
    const zone=document.createElement('div');
    zone.className='slot-zone'+(player?' filled':'');
    zone.style.left=`${slot.xp*100}%`;
    zone.style.top =`${slot.yp*100}%`;
    zone.dataset.slotId=slot.id;
    zone.dataset.role=slot.role;

    if(player){
      const ovr=overallRating(player);
      zone.innerHTML=`
        <button class="slot-remove" title="Çıkar">×</button>
        <span class="slot-filled-role">${slot.role}</span>
        <span class="slot-filled-name">${player.name.split(' ')[0]}</span>
        <span class="slot-filled-name" style="font-size:9px;color:var(--text3)">${ovr}</span>`;
      zone.querySelector('.slot-remove').addEventListener('click', e=>{
        e.stopPropagation();
        delete G.lineup[slot.id]; saveLineup(); renderTaktik(); updateFitUI();
      });
    } else {
      zone.innerHTML=`<span class="slot-role">${slot.role}</span>`;
    }

    // Drag & drop hedefi
    zone.addEventListener('dragover', e=>{ e.preventDefault(); zone.classList.add('dragover'); });
    zone.addEventListener('dragleave', ()=>zone.classList.remove('dragover'));
    zone.addEventListener('drop', e=>{
      e.preventDefault(); zone.classList.remove('dragover');
      const pid2=+e.dataTransfer.getData('playerId'); if(!pid2) return;
      // başka slottan sil
      for(const k of Object.keys(G.lineup)) if(G.lineup[k]===pid2) delete G.lineup[k];
      G.lineup[slot.id]=pid2;
      saveLineup(); renderTaktik(); updateFitUI();
    });
    container.appendChild(zone);
  }
}

function renderBench(){
  const list=$('#benchList'); if(!list) return;
  list.innerHTML='';
  const usedIds=new Set(Object.values(G.lineup));
  const bench=G.players.filter(p=>G.clubRoster.has(p.id)&&!usedIds.has(p.id));
  if(!bench.length){
    list.innerHTML='<span style="font-size:12px;color:var(--text3)">Tüm oyuncular sahada.</span>';
    return;
  }
  for(const p of bench){
    const card=document.createElement('div');
    card.className='bench-card'; card.draggable=true; card.dataset.playerId=p.id;
    const ovr=overallRating(p);
    card.innerHTML=`
      <span class="bench-pos">${p.pref}</span>
      <span class="bench-name">${p.name.split(' ')[0]}</span>
      <span class="bench-ovr ${ovrClass(ovr)}">${ovr}</span>`;
    card.addEventListener('dragstart', e=>{
      e.dataTransfer.setData('playerId', p.id);
      card.classList.add('dragging');
    });
    card.addEventListener('dragend', ()=>card.classList.remove('dragging'));
    list.appendChild(card);
  }
}

function renderSquadInfo(){
  const cont=$('#squadInfoList'); if(!cont) return;
  cont.innerHTML='';
  for(const slot of FORMATIONS[G.formation]){
    const pid=G.lineup[slot.id];
    const player=pid?G.players.find(p=>p.id===pid):null;
    const row=document.createElement('div'); row.className='squad-info-row';
    if(player){
      const ovr=overallRating(player);
      row.innerHTML=`
        <span class="sir-pos">${slot.role}</span>
        <span class="sir-name">${player.name}</span>
        <span class="sir-ovr ${ovrClass(ovr)}">${ovr}</span>`;
    } else {
      row.innerHTML=`
        <span class="sir-pos" style="color:var(--text3)">${slot.role}</span>
        <span class="sir-name sir-empty">Boş slot</span>
        <span class="sir-ovr">—</span>`;
    }
    cont.appendChild(row);
  }
}

// ── Taktik Uygunluğu ─────────────────────────────────────
function updateFitUI(){
  const lineup=getHomeLineup();
  let sum=0,cnt=0,bonus=0;
  const tac=TACTICS[G.tactic];
  for(const sl of lineup){
    if(!sl.player) continue;
    const w=ROLES[sl.role].weights; let s=0;
    for(const k of Object.keys(w)) s+=(sl.player[k]||0)*w[k];
    sum+=s; cnt++;
    if(sl.player.pref===sl.role) bonus+=4;
  }
  const avg=cnt?sum/cnt:0;
  const score=clamp((avg+bonus)/(100+cnt*4),0,1);
  const pct=Math.round(score*100);
  const offset = 213.6*(1-score);
  const fill=$('#fitRingFill');
  if(fill){ fill.style.strokeDashoffset=offset; fill.style.stroke=pct>=70?'#4ade80':pct>=50?'#fbbf24':'#f87171'; }
  const pctEl=$('#fitPct'); if(pctEl) pctEl.textContent=cnt?pct+'%':'—';
  const det=$('#fitDetails');
  if(det) det.textContent=cnt?`${tac.name_tr} · Uygunluk %${pct}\n${tac.desc}`:'Oyuncuları yerleştir.';
}

// ═══════════════════════════════════════════════════════════
// TRANSFER SAYFASI
// ═══════════════════════════════════════════════════════════
function renderTransfer(){
  const search=($('#searchInput')?.value||'').toLowerCase();
  const role=$('#roleFilter')?.value||'';
  const sort=$('#sortFilter')?.value||'overall';

  const allPlayers=[...G.players].filter(p=>{
    if(role&&p.pref!==role) return false;
    if(search&&!p.name.toLowerCase().includes(search)) return false;
    return true;
  });
  allPlayers.sort((a,b)=>{
    if(sort==='overall') return overallRating(b)-overallRating(a);
    return (b[sort]||0)-(a[sort]||0);
  });

  const clubPlayers=allPlayers.filter(p=>G.clubRoster.has(p.id));
  const freePlayers=allPlayers.filter(p=>!G.clubRoster.has(p.id));

  renderPlayerList('#clubRoster', clubPlayers, p=>{
    const btn=document.createElement('button'); btn.className='btn-release'; btn.textContent='ÇIKAR';
    btn.addEventListener('click',()=>{
      if(G.clubRoster.size<=5){alert('Minimum 5 oyuncu gerekli.');return;}
      for(const k of Object.keys(G.lineup)) if(G.lineup[k]===p.id) delete G.lineup[k];
      G.clubRoster.delete(p.id); saveRoster(); saveLineup(); renderAll();
    });
    return btn;
  });

  renderPlayerList('#freeAgents', freePlayers, p=>{
    const btn=document.createElement('button'); btn.className='btn-sign'; btn.textContent='İMZALA';
    btn.addEventListener('click',()=>{
      G.clubRoster.add(p.id); saveRoster(); renderAll();
    });
    return btn;
  });

  const rc=$('#rosterCount'); if(rc) rc.textContent=`${G.clubRoster.size} oyuncu`;
  const fc=$('#freeCount'); if(fc) fc.textContent=`${freePlayers.length} oyuncu`;
}

function renderPlayerList(sel, players, actionFn){
  const cont=$(sel); if(!cont) return;
  cont.innerHTML='';
  for(const p of players){
    const ovr=overallRating(p);
    const card=document.createElement('div'); card.className='player-card-tr';
    card.innerHTML=`
      <div class="pc-ovr-badge ${ovrClass(ovr)}">${ovr}</div>
      <div class="pc-info">
        <div class="pc-name">${p.name}</div>
        <div class="pc-pos">${p.pref} · ${ROLES[p.pref]?.label_tr||p.pref}</div>
        <div class="pc-stats">
          <span class="pc-stat">ATK <span>${p.attack}</span></span>
          <span class="pc-stat">DEF <span>${p.defense}</span></span>
          <span class="pc-stat">HIZ <span>${p.speed}</span></span>
          <span class="pc-stat">FİZ <span>${p.physical}</span></span>
          <span class="pc-stat">PAS <span>${p.passing}</span></span>
        </div>
      </div>
      <div class="pc-action"></div>`;
    card.querySelector('.pc-action').appendChild(actionFn(p));
    cont.appendChild(card);
  }
}

// ═══════════════════════════════════════════════════════════
// MAÇ — LINEUP ÇÖZÜMLEMESİ
// ═══════════════════════════════════════════════════════════
function getHomeLineup(){
  return FORMATIONS[G.formation].map(s=>({
    role:s.role, slotId:s.id,
    player:G.players.find(p=>p.id===G.lineup[s.id]),
    xp:s.xp, yp:s.yp
  }));
}
function isLineupReady(){ return FORMATIONS[G.formation].every(s=>G.lineup[s.id]); }

function renderLineups(){
  const ulH=$('#homeLineupList'), ulA=$('#awayLineupList');
  if(!ulH||!ulA) return;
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

// ── Skor çubuğu ──────────────────────────────────────────
function updateScoreBar(){
  const hN=$('#homeName');   if(hN) hN.textContent='BİZ';
  const aN=$('#awayName');   if(aN) aN.textContent=G.opponent.name;
  const hT=$('#homeTacticBadge'); if(hT) hT.textContent=TACTICS[G.tactic].name_tr;
  const aT=$('#awayTacticBadge'); if(aT) aT.textContent=TACTICS[G.opponent.tactic].name_tr;
  const wk=$('#weekNum'); if(wk) wk.textContent=G.week;
}

// ═══════════════════════════════════════════════════════════
// CANVAS KURULUMU
// ═══════════════════════════════════════════════════════════
const canvas=$('#pitchCanvas');
const ctx=canvas.getContext('2d');

function setupCanvas(){
  ctx.save();
  drawField();
  ctx.restore();
}

// ═══════════════════════════════════════════════════════════
// MAÇ BAŞLATMA / DURDURMA
// ═══════════════════════════════════════════════════════════
function startMatch(){
  if(!isLineupReady()){ alert('Tüm 5 pozisyonu doldur!'); return; }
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
  if(!G.sim.paused){ G.sim.lastTs=performance.now(); requestAnimationFrame(gameLoop); }
}

function resetMatch(full=false){
  G.sim.running=false; G.sim.paused=false;
  if(full){ resetSim(); renderLineups(); }
  $('#score').textContent='0 — 0';
  $('#matchMinute').textContent="0'";
  $('#matchLog').innerHTML='';
  drawFrame();
}

function resetSim(){
  const s=G.sim;
  s.minute=0; s.score={home:0,away:0}; s.xg={home:0,away:0}; s.shots={home:0,away:0};
  s.possession={home:50,away:50}; s.possFrame={home:0,away:0};
  s.accum=0; s.minuteAccum=0; s.counterTimer=0; s.interchangeCd=0;
  s.tackleCooldowns.clear();
  s.ball={x:CW*.28,y:CH/2,vx:0,vy:0,friction:.92,carrier:null,phase:'loose'};
  s.home=[]; s.away=[];
  initPlayers();
  assignKickoff('home');
  updateStats();
  renderLineups();
  updateScoreBar();
}

// ═══════════════════════════════════════════════════════════
// OYUNCU OLUŞTURMA (FİZİK TABANLI)
// ═══════════════════════════════════════════════════════════
function initPlayers(){
  const s=G.sim;
  const homeSlots=FORMATIONS[G.formation];
  const awaySlots=homeSlots.map((sl,i)=>({...sl,id:'A'+(i+1),xp:1-sl.xp}));
  const homeLineup=getHomeLineup();
  const awayLineup=G.opponent.lineup;

  s.home=homeSlots.map((sl,i)=>{
    const px=sl.xp*CW*0.82 + 30;
    const py=sl.yp*CH;
    return makeDynPlayer(sl.role,sl.id,px,py,homeLineup[i].player,'home');
  });
  s.away=awaySlots.map((sl,i)=>{
    const px=CW - (homeSlots[i].xp*CW*0.82+30);
    const py=sl.yp*CH;
    return makeDynPlayer(sl.role,sl.id,px,py,awayLineup[i].player,'away');
  });
}

function makeDynPlayer(role,slotId,sx,sy,playerRef,team){
  return {
    role, slotId, playerRef, team,
    x:sx, y:sy,           // gerçek konum
    vx:0, vy:0,           // hız vektörü (FİZİK)
    tx:sx, ty:sy,         // hedef konum
    fx:sx, fy:sy,         // taktik baz konum
    stamina:100,
    hasBall:false,
    // AI durum makinesi
    ai:{
      state:'position',   // position | chase | support | mark | runner
      targetTTL:0,
      markTarget:null,
    },
    // Görsel yumuşatma için render konum
    rx:sx, ry:sy,
  };
}

// ═══════════════════════════════════════════════════════════
// KICKOFF
// ═══════════════════════════════════════════════════════════
function assignKickoff(team){
  const s=G.sim;
  const arr=team==='home'?s.home:s.away;
  const order=['AM','DM','ST','WG','FB','CB'];
  const carrier=arr.filter(p=>p.playerRef).sort((a,b)=>order.indexOf(a.role)-order.indexOf(b.role))[0];
  const kx=team==='home'?CW*.28:CW*.72;
  const ky=CH/2;
  s.ball.x=kx; s.ball.y=ky; s.ball.vx=0; s.ball.vy=0; s.ball.carrier=null; s.ball.phase='loose';
  if(carrier){
    carrier.x=kx; carrier.y=ky;
    carrier.rx=kx; carrier.ry=ky;
    pickUpBall(carrier);
  }
}

function pickUpBall(player){
  const b=G.sim.ball;
  b.carrier=player; b.phase='carried'; b.vx=0; b.vy=0;
  player.hasBall=true;
  G.sim.possession[player.team]++;
}
function dropBall(player){
  if(player) player.hasBall=false;
  G.sim.ball.carrier=null;
  G.sim.ball.phase='loose';
}

// ═══════════════════════════════════════════════════════════
// GAME LOOP
// ═══════════════════════════════════════════════════════════
function gameLoop(ts){
  if(!G.sim.running||G.sim.paused) return;
  const raw=ts-G.sim.lastTs;
  G.sim.lastTs=ts;
  const dt=Math.min(raw,50)*G.sim.speed;  // ms, capped

  G.sim.accum+=dt;
  G.sim.minuteAccum+=dt;

  const stepMs=1000/G.sim.logicHz;
  while(G.sim.accum>=stepMs){
    logicTick(stepMs/1000);
    G.sim.accum-=stepMs;
  }

  // Dakika sayacı
  while(G.sim.minuteAccum>=G.sim.minuteMs){
    G.sim.minute++;
    G.sim.minuteAccum-=G.sim.minuteMs;
    $('#matchMinute').textContent=`${G.sim.minute}'`;
    if(G.sim.minute>=G.sim.maxMin){
      endMatch(); return;
    }
    opponentAdapt();
  }

  // Görsel lerp (çerçeve bağımsız)
  const alpha=clamp(G.sim.accum/stepMs,0,1);
  for(const p of [...G.sim.home,...G.sim.away]){
    p.rx=lerp(p.rx,p.x,.35);
    p.ry=lerp(p.ry,p.y,.35);
  }

  drawFrame();
  updateStats();

  if(G.sim.running) requestAnimationFrame(gameLoop);
}

function endMatch(){
  G.sim.running=false;
  const s=G.sim.score;
  const result=s.home>s.away?'Kazandık!':s.home<s.away?'Kaybettik.':'Berabere.';
  addLog(`MAÇ BİTTİ ${s.home}–${s.away} — ${result}`,'goal');
  G.week++;
  saveWeek();
  $('#weekNum').textContent=G.week;
}

// ═══════════════════════════════════════════════════════════
// MANTIK ADIMI (FİZİK + AI)
// ═══════════════════════════════════════════════════════════
function logicTick(dt){
  const s=G.sim;
  const homeTac=TACTICS[G.tactic];
  const awayTac=TACTICS[G.opponent.tactic];

  s.interchangeCd-=dt;
  if(s.interchangeCd<=0){ doInterchange(); s.interchangeCd=8+Math.random()*6; }
  if(s.counterTimer>0) s.counterTimer-=dt;

  // 1. Taktik baz konumlarını güncelle
  updateTacticAnchors(s.home, homeTac, 'home');
  updateTacticAnchors(s.away, awayTac, 'away');

  // 2. AI karar ver
  for(const p of s.home) aiDecide(p, homeTac, awayTac, dt);
  for(const p of s.away) aiDecide(p, awayTac, homeTac, dt);

  // 3. Ayrışma (separation)
  applySeparation([...s.home,...s.away]);

  // 4. Oyuncu hareketi (fiziğe dayalı)
  for(const p of [...s.home,...s.away]) movePlayer(p, dt);

  // 5. Top fiziği
  updateBallPhysics(dt);

  // 6. Çarpışma & top kapma
  checkBallPickup();

  // 7. Olay motor
  eventEngine(dt, homeTac, awayTac);

  // 8. Stamina
  staminaTick(dt, homeTac, awayTac);
}

// ── Taktik Çapa Konumları ───────────────────────────────
function updateTacticAnchors(arr, tac, team){
  const s=G.sim;
  const isAttacking = (s.ball.carrier && (team==='home'?s.home:s.away).includes(s.ball.carrier))
    || (!s.ball.carrier && Math.random()<.5);

  for(const p of arr){
    let ax, ay;
    const slots=FORMATIONS[G.formation];

    // Baz koordinat (ev/deplasman ayrımı)
    if(team==='home'){
      const sl=slots.find(s2=>s2.id===p.slotId);
      if(sl){ ax=sl.xp*CW*0.82+30; ay=sl.yp*CH; }
      else { ax=CW/2; ay=CH/2; }
    } else {
      const sl=slots.find((s2,i)=>'A'+(i+1)===p.slotId);
      if(sl){ ax=CW-(sl.xp*CW*0.82+30); ay=sl.yp*CH; }
      else { ax=CW/2; ay=CH/2; }
    }

    // Taktik kaydırma
    const dir = team==='home'?1:-1;
    let advance = tac.lineH * 120;

    if(isAttacking){
      if(p.role==='ST') advance+=40;
      else if(p.role==='AM') advance+=28;
      else if(p.role==='WG') advance+=22;
      else if(p.role==='DM') advance+=10;
    } else {
      advance -= tac.defDepth*30;
      if(p.role==='CB') advance-=24;
      else if(p.role==='FB') advance-=16;
      else if(p.role==='DM') advance-=14;
    }

    // Kanat oyunu: WG açılır
    if(p.role==='WG' && tac.wingBias>.6){
      const wingPush=(tac.wingBias-0.6)*80;
      ay=ay<CH/2 ? Math.max(20,ay-wingPush) : Math.min(CH-20,ay+wingPush);
    }

    // Otobüs: defans çizgisi geriler
    if(tac.busFactor>.3 && ['CB','FB','DM'].includes(p.role)){
      advance -= tac.busFactor*40;
    }

    p.fx=clamp(ax+dir*advance, 20, CW-20);
    p.fy=clamp(ay, 20, CH-20);
  }
}

// ── AI Karar Makinesi ────────────────────────────────────
function aiDecide(p, myTac, oppTac, dt){
  const s=G.sim;
  const b=s.ball;
  const isHome=p.team==='home';
  const myArr=isHome?s.home:s.away;
  const oppArr=isHome?s.away:s.home;

  p.ai.targetTTL-=dt;

  // Topu ben taşıyorum
  if(b.carrier===p){
    p.ai.state='carry';
    // Top benim — pozisyona göre hareket
    if(p.ai.targetTTL<=0){
      const dir=isHome?1:-1;
      p.tx=clamp(p.x+dir*(20+Math.random()*20), 20, CW-20);
      p.ty=clamp(p.y+randn()*14, 20, CH-20);
      p.ai.targetTTL=0.25+Math.random()*0.2;
    }
    return;
  }

  // Takımım topda
  if(b.carrier && myArr.includes(b.carrier)){
    // Destek pozisyonu
    const d=dist(p.x,p.y,b.carrier.x,b.carrier.y);
    if(d<100 && p.ai.state!=='runner'){
      p.ai.state='support';
      if(p.ai.targetTTL<=0){
        // Carrier'ın ilerisi ve yanı
        const dir=isHome?1:-1;
        const angle=Math.atan2(p.y-b.carrier.y,p.x-b.carrier.x)+randn()*0.4;
        const rad=50+Math.random()*50;
        p.tx=clamp(b.carrier.x+Math.cos(angle)*rad, 20, CW-20);
        p.ty=clamp(b.carrier.y+Math.sin(angle)*rad, 20, CH-20);
        p.ai.targetTTL=0.3+Math.random()*0.3;
      }
    } else {
      // Taktik pozisyona git
      p.ai.state='position';
      if(p.ai.targetTTL<=0){
        const jitter=ROLES[p.role].roam*.4;
        p.tx=clamp(p.fx+randn()*jitter, 20, CW-20);
        p.ty=clamp(p.fy+randn()*jitter, 20, CH-20);
        p.ai.targetTTL=0.5+Math.random()*0.5;
      }
    }
    return;
  }

  // Rakip topda — savunma
  if(b.carrier && oppArr.includes(b.carrier)){
    const myDistToBall=dist(p.x,p.y,b.carrier.x,b.carrier.y);

    // Press hesapla
    let pressThresh=120;
    if(myTac.pressInt>.7) pressThresh=180;
    if(myTac.busFactor>.3) pressThresh=60;
    if(p.role==='CB') pressThresh*=0.55;
    if(p.role==='DM') pressThresh*=0.8;

    const tcKey=p.slotId;
    const tcCd=s.tackleCooldowns.get(tcKey)||0;

    if(myDistToBall<pressThresh && Math.random()<myTac.chaseTight && tcCd<=0){
      p.ai.state='chase';
      if(p.ai.targetTTL<=0){
        p.tx=clamp(b.carrier.x+(randn()*8),20,CW-20);
        p.ty=clamp(b.carrier.y+(randn()*8),20,CH-20);
        p.ai.targetTTL=0.12+Math.random()*0.1;
      }
    } else {
      // Mark/cover pozisyonu
      p.ai.state='mark';
      if(p.ai.targetTTL<=0){
        // Kapıyı kapat
        const goalX=isHome?0:CW;
        const goalY=CH/2;
        const mx=lerp(b.carrier.x,goalX,.45)+(randn()*20);
        const my=lerp(b.carrier.y,goalY,.35)+(randn()*20);
        p.tx=clamp(mx,20,CW-20); p.ty=clamp(my,20,CH-20);
        p.ai.targetTTL=0.4+Math.random()*0.35;
      }
    }
    return;
  }

  // Top serbest
  if(!b.carrier){
    const myDist=dist(p.x,p.y,b.x,b.y);
    if(myDist<100){
      p.ai.state='chase';
      p.tx=b.x; p.ty=b.y; p.ai.targetTTL=0.1;
    } else {
      p.ai.state='position';
      if(p.ai.targetTTL<=0){
        const jitter=ROLES[p.role].roam*.35;
        p.tx=clamp(p.fx+randn()*jitter,20,CW-20);
        p.ty=clamp(p.fy+randn()*jitter,20,CH-20);
        p.ai.targetTTL=0.5+Math.random()*0.5;
      }
    }
  }
}

// ── Oyuncu Hareketi — Fizik (hız, momentum, sürtünme) ────
function movePlayer(p, dt){
  const dx=p.tx-p.x, dy=p.ty-p.y;
  const d=Math.hypot(dx,dy);
  if(d<0.5){ p.vx*=.85; p.vy*=.85; p.x+=p.vx*dt; p.y+=p.vy*dt; return; }

  const spd=(p.playerRef?p.playerRef.speed:60)/100;
  const stam=clamp((p.stamina||100)/100,0.4,1.0);
  let maxSpeed=p.ai.state==='chase'||p.ai.state==='carry'||p.ai.state==='runner'
    ? 155+spd*120  // koşarken
    : 90+spd*60;   // yürürken

  maxSpeed*=stam;

  // İvme ile yaklaş
  const accel=maxSpeed*5;
  const ddx=(dx/d)*accel; const ddy=(dy/d)*accel;
  p.vx=lerp(p.vx,ddx*dt,.45);
  p.vy=lerp(p.vy,ddy*dt,.45);

  // Hız kısıt
  const spd2=Math.hypot(p.vx,p.vy);
  if(spd2>maxSpeed){ p.vx=(p.vx/spd2)*maxSpeed; p.vy=(p.vy/spd2)*maxSpeed; }

  p.x=clamp(p.x+p.vx*dt, 5, CW-5);
  p.y=clamp(p.y+p.vy*dt, 5, CH-5);

  // Top taşıyorsa top da hareket eder
  if(G.sim.ball.carrier===p){
    G.sim.ball.x=p.x; G.sim.ball.y=p.y;
  }
}

// ── Ayrışma (collision avoidance) ──────────────────────
function applySeparation(all){
  for(let i=0;i<all.length;i++){
    const a=all[i];
    for(let j=i+1;j<all.length;j++){
      const b=all[j];
      const dx=a.x-b.x, dy=a.y-b.y, d=Math.hypot(dx,dy);
      const minD=sameTeam(a,b)?36:28;
      if(d<minD&&d>0){
        const push=(minD-d)*0.3;
        a.x+=(dx/d)*push; a.y+=(dy/d)*push;
        b.x-=(dx/d)*push; b.y-=(dy/d)*push;
      }
    }
  }
}
const sameTeam=(a,b)=>a.team===b.team;

// ── Top Fiziği ───────────────────────────────────────────
function updateBallPhysics(dt){
  const b=G.sim.ball;
  if(b.phase==='carried') return;          // Taşınıyorsa hareket moveplayer'da
  if(b.phase==='traveling'||b.phase==='loose'){
    b.x+=b.vx*dt; b.y+=b.vy*dt;
    b.vx*=Math.pow(b.friction, dt*60);
    b.vy*=Math.pow(b.friction, dt*60);
    // Saha sınırı — sekme
    if(b.x<10||b.x>CW-10){ b.vx*=-0.6; b.x=clamp(b.x,10,CW-10); }
    if(b.y<10||b.y>CH-10){ b.vy*=-0.6; b.y=clamp(b.y,10,CH-10); }
    // Durdu
    if(Math.hypot(b.vx,b.vy)<5&&b.phase==='loose') b.phase='loose';
    if(b.phase==='traveling'&&Math.hypot(b.vx,b.vy)<8) b.phase='loose';
  }
}

// ── Top Kapma ────────────────────────────────────────────
function checkBallPickup(){
  const b=G.sim.ball;
  if(b.phase==='carried') return;
  const all=[...G.sim.home,...G.sim.away].filter(p=>p.playerRef);
  all.sort((a,b2)=>dist(a.x,a.y,b.x,b.y)-dist(b2.x,b2.y,b.x,b.y));
  for(const p of all.slice(0,3)){
    const d=dist(p.x,p.y,b.x,b.y);
    if(d<20){
      pickUpBall(p);
      const tac=p.team==='home'?TACTICS[G.tactic]:TACTICS[G.opponent.tactic];
      if(tac.counterTrig>0.75){
        const progress=p.team==='home'?p.x/CW:(CW-p.x)/CW;
        if(progress<0.4){ G.sim.counterTimer=3.5; addLog('Kontra fırsatı!','info'); }
      }
      break;
    }
  }
}

// ── İnterchange ──────────────────────────────────────────
function doInterchange(){
  for(const arr of [G.sim.home,G.sim.away]){
    const am=arr.find(p=>p.role==='AM');
    const wgs=arr.filter(p=>p.role==='WG');
    if(am&&wgs.length){
      const w=wgs[Math.floor(Math.random()*wgs.length)];
      [am.fx,w.fx]=[w.fx+(randn()*16),am.fx+(randn()*16)];
      [am.fy,w.fy]=[w.fy+(randn()*16),am.fy+(randn()*16)];
    }
  }
}

// ═══════════════════════════════════════════════════════════
// OLAY MOTORU — pas, şut, orta, mücadele
// ═══════════════════════════════════════════════════════════
function eventEngine(dt, homeTac, awayTac){
  const s=G.sim;
  const b=s.ball;
  if(!b.carrier) return;
  if(b.phase!=='carried') return;

  const carrier=b.carrier;
  const isHome=carrier.team==='home';
  const myTac=isHome?homeTac:awayTac;
  const oppTac=isHome?awayTac:homeTac;
  const myArr=isHome?s.home:s.away;
  const oppArr=isHome?s.away:s.home;

  // Mücadele kontrolü (önce)
  if(tryTackle(carrier, oppArr, oppTac)) return;

  // Olay tetikleme olasılığı
  const eventProb = 0.45 * myTac.tempo * dt;
  if(Math.random()>eventProb) return;

  const action=pickAction(carrier, myTac, oppTac, myArr, oppArr, isHome);
  executeAction(action, carrier, myTac, oppTac, myArr, oppArr, isHome);
}

// ── Mücadele / Pres ──────────────────────────────────────
function tryTackle(carrier, oppArr, oppTac){
  const s=G.sim;
  for(const opp of oppArr){
    if(!opp.playerRef) continue;
    const d=dist(opp.x,opp.y,carrier.x,carrier.y);
    if(d>24) continue;
    const tcKey=opp.slotId;
    if((s.tackleCooldowns.get(tcKey)||0)>0) continue;

    const defPow=(opp.playerRef.defense*.45+opp.playerRef.physical*.55);
    const attPow=(carrier.playerRef?.passing*.35+carrier.playerRef?.speed*.35+carrier.playerRef?.physical*.3)||50;
    let prob=clamp(0.15+oppTac.pressInt*.45+(defPow-attPow)*.002,.04,.78);
    if(oppTac===TACTICS.gegen) prob=clamp(prob+.14,0,.88);
    if(oppTac===TACTICS.park)  prob=clamp(prob-.10,0,.88);

    if(Math.random()<prob){
      // Top kaybedildi!
      addLog(`${opp.playerRef.name.split(' ')[0]} topu kesti!`,'tackle');
      const oldBall={x:carrier.x,y:carrier.y};
      dropBall(carrier);
      // Top'a küçük hız ver — mücadele yönüne
      const ang=Math.atan2(carrier.y-opp.y,carrier.x-opp.x);
      G.sim.ball.vx=Math.cos(ang)*60+randn()*20;
      G.sim.ball.vy=Math.sin(ang)*60+randn()*20;
      G.sim.ball.phase='traveling';
      // Kazanan yakalamaya çalışsın
      opp.tx=oldBall.x; opp.ty=oldBall.y; opp.ai.state='chase'; opp.ai.targetTTL=0.5;
      s.tackleCooldowns.set(tcKey,1.5);
      return true;
    }
  }
  return false;
}

// ── Hareket Seç ─────────────────────────────────────────
function pickAction(carrier, myTac, oppTac, myArr, oppArr, isHome){
  const s=G.sim;
  const progRaw=carrier.x/CW;
  const progress=isHome?progRaw:1-progRaw;

  const pressure=oppArr.some(o=>o.playerRef&&dist(o.x,o.y,carrier.x,carrier.y)<28);

  // xG bazlı atış olasılığı
  let shotP=0.07+progress*.25+(carrier.playerRef?.attack||60)*.001+myTac.riskFactor*.12;
  if(oppTac.busFactor>.3) shotP*=(1-oppTac.busFactor*.4);
  if(s.counterTimer>0&&myTac.counterTrig>.7) shotP+=.12;
  if(pressure) shotP*=0.75;
  shotP=clamp(shotP,.04,.65);

  // Pas olasılığı
  let passP=clamp(myTac.passBias*.7+(pressure?.18:0),.25,.80);

  // Orta (kanat)
  const winger=myArr.find(p=>p===carrier&&p.role==='WG');
  let crossP=winger&&progress>.55?myTac.wingBias*.18:0;

  // Ara pas
  let throughP=myTac.passBias>.75?.10:.04;

  // Uzun top
  let longP=myTac.counterTrig>.7?.10:.03;

  // Sürükle/tut
  const holdP=0.12;

  const total=shotP+passP+crossP+throughP+longP+holdP;
  let r=Math.random()*total;
  r-=shotP;  if(r<=0) return 'shot';
  r-=passP;  if(r<=0) return 'pass';
  r-=crossP; if(r<=0) return 'cross';
  r-=throughP; if(r<=0) return 'through';
  r-=longP;  if(r<=0) return 'long';
  return 'hold';
}

// ── Olay Uygula ─────────────────────────────────────────
function executeAction(action, carrier, myTac, oppTac, myArr, oppArr, isHome){
  if(action==='shot')    doShot(carrier, myTac, oppTac, oppArr, isHome);
  else if(action==='pass')    doPass(carrier, myTac, oppTac, myArr, oppArr, isHome);
  else if(action==='cross')   doCross(carrier, myArr, oppArr, isHome);
  else if(action==='through') doThrough(carrier, myArr, isHome);
  else if(action==='long')    doLong(carrier, myArr, isHome);
  // hold: zaten hareket ediyorlar
}

// ── ŞUT ─────────────────────────────────────────────────
function doShot(carrier, myTac, oppTac, oppArr, isHome){
  const s=G.sim;
  const goalX=isHome?CW:0;
  const goalCX=isHome?CW-8:8;
  const progRaw=carrier.x/CW;
  const progress=isHome?progRaw:1-progRaw;
  const atk=(carrier.playerRef?.attack||60)/100;
  const dist2goal=dist(carrier.x,carrier.y,goalCX,CH/2);

  // xG hesabı — mesafe, açı, oyuncu kalitesi
  const distFactor=clamp(1-(dist2goal/(CW*.7)),.05,1);
  const angleRad=Math.atan2(Math.abs(carrier.y-CH/2), Math.abs(carrier.x-goalCX));
  const angleFactor=clamp(1-angleRad/1.4,.2,1);
  let xg=0.08+distFactor*.35+angleFactor*.25+atk*.15+myTac.riskFactor*.08+randn()*.02;
  xg*=(1-oppTac.busFactor*.45);
  xg=clamp(xg,.04,.72);

  s.shots[isHome?'home':'away']++;
  s.xg[isHome?'home':'away']+=xg;

  // Blok kontrolü — aradadaki savunmacı
  const blocked=oppArr.some(o=>o.playerRef&&ptLineDist(o.x,o.y,carrier.x,carrier.y,goalCX,CH/2)<24)
    &&Math.random()<.28+oppTac.defDepth*.15;

  if(blocked){
    addLog(`${carrier.playerRef.name.split(' ')[0]}'ın şutu bloklandı!`,'info');
    // Geri sekme
    const ang=Math.atan2(carrier.y-(CH/2), carrier.x-goalCX)+Math.PI+(randn()*.4);
    dropBall(carrier);
    s.ball.vx=Math.cos(ang)*90; s.ball.vy=Math.sin(ang)*90; s.ball.phase='traveling';
    return;
  }

  const goal=Math.random()<xg;
  addLog(`${carrier.playerRef.name.split(' ')[0]} şut! xG:${xg.toFixed(2)}${goal?' ⚽':''}`,'shot');

  if(goal){
    // Gol!
    s.score[isHome?'home':'away']++;
    updateScore();
    addLog(`⚽ GOL! ${carrier.playerRef.name} — ${s.score.home}–${s.score.away}`,'goal');
    showGoalAnim(carrier.playerRef.name, isHome);
    setTimeout(()=>{
      resetAfterGoal(isHome?'away':'home');
    },1800);
    dropBall(carrier);
    s.ball.x=goalCX; s.ball.y=CH/2;
    s.ball.vx=0; s.ball.vy=0;
  } else {
    // Kale dışı / kurtarış
    const ang=Math.atan2(CH/2-carrier.y, goalX-carrier.x)+(randn()*.5);
    dropBall(carrier);
    s.ball.vx=Math.cos(ang)*120; s.ball.vy=Math.sin(ang)*120;
    s.ball.phase='traveling'; s.ball.friction=.88;
  }
}

function resetAfterGoal(nextTeam){
  const s=G.sim;
  // Oyuncuları pozisyonlarına gönder
  for(const p of [...s.home,...s.away]){
    p.vx=0; p.vy=0;
    p.tx=p.fx; p.ty=p.fy;
    p.ai.state='position'; p.ai.targetTTL=0;
    p.hasBall=false;
  }
  s.ball.carrier=null; s.ball.phase='loose';
  assignKickoff(nextTeam);
}

// ── PAS ─────────────────────────────────────────────────
function doPass(carrier, myTac, oppTac, myArr, oppArr, isHome){
  const s=G.sim;
  const cands=myArr.filter(p=>p!==carrier&&p.playerRef&&p.ai.state!=='carry');
  if(!cands.length) return;

  const goalX=isHome?CW:0, goalY=CH/2;
  const scored=cands.map(p=>{
    const d=dist(carrier.x,carrier.y,p.x,p.y);
    const prog=isHome?p.x/CW:(CW-p.x)/CW;
    const ang1=Math.atan2(goalY-carrier.y, goalX-carrier.x);
    const ang2=Math.atan2(goalY-p.y, goalX-p.x);
    const aDiff=Math.abs(ang1-ang2);
    const pas=(p.playerRef.passing||60)/100;
    const gap=d<35?(35-d)*.02:0;
    return {p, score:prog*1.1+(1-aDiff/Math.PI)*.55+pas*.9-gap};
  }).sort((a,b)=>b.score-a.score);

  const target=scored[0].p;
  const d=dist(carrier.x,carrier.y,target.x,target.y);

  // Kesme kontrolü
  const interceptBase=oppArr.some(o=>o.playerRef&&ptLineDist(o.x,o.y,carrier.x,carrier.y,target.x,target.y)<22);
  const pasAccuracy=(carrier.playerRef?.passing||60)/100;
  const interceptChance=interceptBase?clamp(0.35-pasAccuracy*.20+oppTac.pressInt*.12,.05,.65):0;

  if(interceptChance>0&&Math.random()<interceptChance){
    // Pas kesildi
    addLog(`${carrier.playerRef.name.split(' ')[0]}'ın pası kesildi!`,'tackle');
    const interceptor=oppArr.filter(o=>o.playerRef).sort((a,b)=>
      ptLineDist(a.x,a.y,carrier.x,carrier.y,target.x,target.y)-
      ptLineDist(b.x,b.y,carrier.x,carrier.y,target.x,target.y))[0];
    if(interceptor){
      // Top araya gidiyor
      const mx=lerp(carrier.x,target.x,.45)+randn()*15;
      const my=lerp(carrier.y,target.y,.45)+randn()*15;
      dropBall(carrier);
      s.ball.x=mx; s.ball.y=my;
      const ang=Math.atan2(interceptor.y-my,interceptor.x-mx);
      s.ball.vx=Math.cos(ang)*80; s.ball.vy=Math.sin(ang)*80; s.ball.phase='traveling';
    }
    return;
  }

  addLog(`${carrier.playerRef.name.split(' ')[0]} → ${target.playerRef.name.split(' ')[0]}`,'pass');
  // Topu fırlat
  const spd=clamp(18+d/35,20,38);
  const ang=Math.atan2(target.y-carrier.y,target.x-carrier.x);
  const scatter=(1-(carrier.playerRef?.passing||60)/100)*.25;
  dropBall(carrier);
  s.ball.vx=(Math.cos(ang)+randn()*scatter)*spd*60;
  s.ball.vy=(Math.sin(ang)+randn()*scatter)*spd*60;
  s.ball.phase='traveling'; s.ball.friction=.90;

  // Hedef koşacak
  target.tx=target.x+(Math.cos(ang)*30); target.ty=target.y+(Math.sin(ang)*15);
  target.ai.state='runner'; target.ai.targetTTL=0.6;
}

// ── ORTA ────────────────────────────────────────────────
function doCross(carrier, myArr, oppArr, isHome){
  const s=G.sim;
  const targets=myArr.filter(p=>p!==carrier&&p.playerRef&&['ST','AM'].includes(p.role));
  if(!targets.length){ doPass(carrier,TACTICS[isHome?G.tactic:G.opponent.tactic],TACTICS[isHome?G.opponent.tactic:G.tactic],myArr,oppArr,isHome); return; }
  const target=targets[Math.floor(Math.random()*targets.length)];
  addLog(`${carrier.playerRef.name.split(' ')[0]} orta yapıyor!`,'pass');
  const goalX=isHome?CW-30:30;
  const landX=lerp(target.x,goalX,.55)+randn()*20;
  const landY=clamp(target.y+randn()*35, GOAL_TOP-20, GOAL_BOT+20);
  const ang=Math.atan2(landY-carrier.y,landX-carrier.x);
  dropBall(carrier);
  s.ball.vx=Math.cos(ang)*100; s.ball.vy=Math.sin(ang)*100; s.ball.phase='traveling'; s.ball.friction=.91;
  target.tx=landX; target.ty=landY; target.ai.state='runner'; target.ai.targetTTL=1.0;
}

// ── ARA PAS ──────────────────────────────────────────────
function doThrough(carrier, myArr, isHome){
  const s=G.sim;
  const dir=isHome?1:-1;
  const runners=myArr.filter(p=>p!==carrier&&p.playerRef&&['ST','WG','AM'].includes(p.role))
    .sort((a,b)=>(isHome?b.x-a.x:a.x-b.x));
  if(!runners.length) return;
  const target=runners[0];
  addLog(`${carrier.playerRef.name.split(' ')[0]} ara pası!`,'pass');
  const leadX=clamp(target.x+dir*55,20,CW-20);
  const leadY=clamp(target.y+randn()*20,20,CH-20);
  const ang=Math.atan2(leadY-carrier.y,leadX-carrier.x);
  dropBall(carrier);
  s.ball.vx=Math.cos(ang)*130; s.ball.vy=Math.sin(ang)*130; s.ball.phase='traveling'; s.ball.friction=.89;
  target.tx=leadX; target.ty=leadY; target.ai.state='runner'; target.ai.targetTTL=1.2;
}

// ── UZUN TOP ─────────────────────────────────────────────
function doLong(carrier, myArr, isHome){
  const s=G.sim;
  const dir=isHome?1:-1;
  const targets=myArr.filter(p=>p!==carrier&&p.playerRef&&['ST','WG'].includes(p.role));
  if(!targets.length) return;
  const target=targets[Math.floor(Math.random()*targets.length)];
  addLog(`${carrier.playerRef.name.split(' ')[0]} uzun top!`,'pass');
  const landX=clamp(target.x+dir*(80+Math.random()*60),20,CW-20);
  const landY=clamp(target.y+randn()*40,20,CH-20);
  const ang=Math.atan2(landY-carrier.y,landX-carrier.x);
  dropBall(carrier);
  s.ball.vx=Math.cos(ang)*150; s.ball.vy=Math.sin(ang)*150; s.ball.phase='traveling'; s.ball.friction=.87;
  target.tx=landX; target.ty=landY; target.ai.state='runner'; target.ai.targetTTL=1.5;
  s.counterTimer=3.5;
}

// ── Stamina ──────────────────────────────────────────────
function staminaTick(dt, homeTac, awayTac){
  const decay=(p,tac)=>{
    let d=0.20*tac.tempo;
    d+=tac.pressInt*.15;
    if(p.ai.state==='chase'||p.ai.state==='runner') d+=.25;
    p.stamina=Math.max(0,p.stamina-d*dt*100);
  };
  G.sim.home.forEach(p=>decay(p,homeTac));
  G.sim.away.forEach(p=>decay(p,awayTac));
}

// ═══════════════════════════════════════════════════════════
// RENDER
// ═══════════════════════════════════════════════════════════
function drawField(){
  ctx.clearRect(0,0,CW,CH);

  // Çim şeritleri
  for(let i=0;i<6;i++){
    ctx.fillStyle=i%2?'#1a4e1a':'#1d5620';
    ctx.fillRect(i*(CW/6),0,CW/6,CH);
  }

  // Dış çizgi
  ctx.strokeStyle='rgba(255,255,255,0.65)';
  ctx.lineWidth=2;
  ctx.strokeRect(6,6,CW-12,CH-12);

  // Orta çizgi
  ctx.beginPath(); ctx.moveTo(CW/2,6); ctx.lineTo(CW/2,CH-6); ctx.stroke();

  // Orta daire
  ctx.beginPath(); ctx.arc(CW/2,CH/2,56,0,Math.PI*2); ctx.stroke();
  ctx.fillStyle='rgba(255,255,255,.6)';
  ctx.beginPath(); ctx.arc(CW/2,CH/2,3,0,Math.PI*2); ctx.fill();

  // Sol kale alanı
  ctx.strokeStyle='rgba(255,255,255,0.55)';
  ctx.strokeRect(6,CH*.25,60,CH*.5);
  ctx.strokeRect(6,CH*.355,26,CH*.29);
  // Kale direği
  ctx.strokeStyle='rgba(255,255,255,0.9)';
  ctx.lineWidth=4;
  ctx.beginPath(); ctx.moveTo(6,GOAL_TOP); ctx.lineTo(6,GOAL_BOT); ctx.stroke();

  // Sağ kale alanı
  ctx.strokeStyle='rgba(255,255,255,0.55)';
  ctx.lineWidth=2;
  ctx.strokeRect(CW-66,CH*.25,60,CH*.5);
  ctx.strokeRect(CW-32,CH*.355,26,CH*.29);
  ctx.strokeStyle='rgba(255,255,255,0.9)';
  ctx.lineWidth=4;
  ctx.beginPath(); ctx.moveTo(CW-6,GOAL_TOP); ctx.lineTo(CW-6,GOAL_BOT); ctx.stroke();
  ctx.lineWidth=1.5;
}

function drawFrame(){
  drawField();

  // Top iz izi (glow)
  drawBall();

  // Oyuncular
  const s=G.sim;
  for(const p of s.home) drawPlayer(p,'home');
  for(const p of s.away) drawPlayer(p,'away');
}

function drawPlayer(p, team){
  if(!p.playerRef) return;
  const x=p.rx, y=p.ry;
  const isCarrier=G.sim.ball.carrier===p;
  const stam=clamp((p.stamina||100)/100,0,1);

  // Gölge
  ctx.fillStyle='rgba(0,0,0,0.3)';
  ctx.beginPath(); ctx.ellipse(x,y+13,9,4,0,0,Math.PI*2); ctx.fill();

  // Daire gövde
  const baseColor=team==='home'?'#3b82f6':'#ef4444';
  ctx.fillStyle=baseColor;
  ctx.beginPath(); ctx.arc(x,y,13,0,Math.PI*2); ctx.fill();

  // Stamina çemberi
  const stAngle=-Math.PI/2;
  ctx.strokeStyle=stam>.5?'rgba(74,222,128,0.7)':'rgba(251,191,36,0.7)';
  ctx.lineWidth=2.5;
  ctx.beginPath(); ctx.arc(x,y,15,stAngle,stAngle+stam*Math.PI*2); ctx.stroke();

  // Taşıyıcı halkası
  if(isCarrier){
    ctx.strokeStyle='rgba(255,255,255,0.9)';
    ctx.lineWidth=2;
    ctx.beginPath(); ctx.arc(x,y,19,0,Math.PI*2); ctx.stroke();
  }

  // Rol yazısı
  ctx.fillStyle='#fff';
  ctx.font='bold 9px "Barlow Condensed",sans-serif';
  ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.fillText(p.role,x,y);

  // İsim
  ctx.fillStyle='rgba(255,255,255,0.85)';
  ctx.font='10px "Barlow Condensed",sans-serif';
  ctx.fillText(p.playerRef.name.split(' ')[0],x,y-23);

  // Chase göstergesi
  if(p.ai.state==='chase'){
    ctx.strokeStyle='rgba(251,191,36,.5)';
    ctx.lineWidth=1;
    ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(G.sim.ball.x,G.sim.ball.y); ctx.stroke();
  }

  ctx.lineWidth=1;
}

function drawBall(){
  const b=G.sim.ball;
  // Glow
  const spd=Math.hypot(b.vx,b.vy);
  if(spd>30){
    const grd=ctx.createRadialGradient(b.x,b.y,0,b.x,b.y,12+spd*.03);
    grd.addColorStop(0,'rgba(255,255,255,0.4)');
    grd.addColorStop(1,'transparent');
    ctx.fillStyle=grd;
    ctx.beginPath(); ctx.arc(b.x,b.y,12+spd*.03,0,Math.PI*2); ctx.fill();
  }

  // Top
  ctx.fillStyle='#fff';
  ctx.beginPath(); ctx.arc(b.x,b.y,6,0,Math.PI*2); ctx.fill();
  ctx.strokeStyle='#333';
  ctx.lineWidth=1;
  ctx.beginPath(); ctx.arc(b.x,b.y,6,0,Math.PI*2); ctx.stroke();

  // Pentagon deseni
  ctx.fillStyle='rgba(0,0,0,0.3)';
  for(let i=0;i<5;i++){
    const ang=i/5*Math.PI*2;
    ctx.beginPath(); ctx.arc(b.x+Math.cos(ang)*3,b.y+Math.sin(ang)*3,1.2,0,Math.PI*2); ctx.fill();
  }
}

// ═══════════════════════════════════════════════════════════
// İSTATİSTİKLER
// ═══════════════════════════════════════════════════════════
function updateStats(){
  const s=G.sim;
  const total=s.possFrame.home+s.possFrame.away+1;
  // Topa sahip: taşıyan takıma +1
  if(s.ball.carrier){
    s.possFrame[s.ball.carrier.team]++;
  }
  const ph=Math.round((s.possFrame.home/total)*100);
  const pa=100-ph;

  const hp=$('#statPosHome'); if(hp) hp.textContent=ph;
  const ap=$('#statPosAway'); if(ap) ap.textContent=pa;
  const bar=$('#posBar'); if(bar){
    const fill=bar.querySelector('.mstat-bar-home');
    if(fill) fill.style.width=ph+'%';
  }

  const shH=$('#statShotsHome'); if(shH) shH.textContent=s.shots.home;
  const shA=$('#statShotsAway'); if(shA) shA.textContent=s.shots.away;
  const xgH=$('#statXgHome'); if(xgH) xgH.textContent=s.xg.home.toFixed(1);
  const xgA=$('#statXgAway'); if(xgA) xgA.textContent=s.xg.away.toFixed(1);
}

function updateScore(){
  const s=G.sim;
  $('#score').textContent=`${s.score.home} — ${s.score.away}`;
}

// ═══════════════════════════════════════════════════════════
// GOL ANİMASYONU
// ═══════════════════════════════════════════════════════════
function showGoalAnim(scorer, isHome){
  const ov=$('#goalOverlay');
  const sub=$('#goalSub');
  if(!ov) return;
  if(sub) sub.textContent=`${scorer} · ${G.sim.score.home}–${G.sim.score.away}`;
  ov.classList.add('show');
  setTimeout(()=>ov.classList.remove('show'),1700);
}

// ═══════════════════════════════════════════════════════════
// MAÇ LOGU
// ═══════════════════════════════════════════════════════════
function addLog(text, type='info'){
  const log=$('#matchLog'); if(!log) return;
  const el=document.createElement('div');
  el.className=`log-entry log-${type}`;
  el.innerHTML=`<span class="log-min">${G.sim.minute}'</span><span class="log-text">${text}</span>`;
  log.prepend(el);
  // Maksimum 60 entry
  while(log.children.length>60) log.removeChild(log.lastChild);
}

// ═══════════════════════════════════════════════════════════
// BAŞLAT
// ═══════════════════════════════════════════════════════════
init();
