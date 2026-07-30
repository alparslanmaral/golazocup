// ╔══════════════════════════════════════════════════════════════════╗
// ║  VOLTA MENEJERİ v4 — YENİ AI MOTORU (utility tabanlı)           ║
// ║  Taşıyıcı: tara → puanla → karar ver → uygula                   ║
// ║  Topsuz: destek noktası, arkaya koşu, oyun kurma                ║
// ║  Savunma: pres ataması, adam markajı, savunma hattı             ║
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

// Pozisyona göre OVR ağırlıkları — her rol kendi işine yaramayan statlardan
// daha az etkilensin (ör. ST'nin defansı, CB'nin hızı kadar önemli değil)
const OVR_WEIGHTS = {
  GK:{ gk:.55, physical:.15, speed:.10, defense:.12, passing:.05, attack:.03 },
  CB:{ defense:.42, physical:.23, speed:.10, passing:.15, attack:.07, gk:.03 },
  FB:{ defense:.25, speed:.25, physical:.13, passing:.20, attack:.13, gk:.04 },
  DM:{ defense:.28, passing:.28, physical:.14, speed:.16, attack:.10, gk:.04 },
  AM:{ passing:.28, attack:.28, speed:.16, physical:.10, defense:.14, gk:.04 },
  WG:{ speed:.28, attack:.28, passing:.18, physical:.10, defense:.12, gk:.04 },
  ST:{ attack:.38, physical:.18, speed:.20, passing:.12, defense:.08, gk:.04 },
};
function overallRating(p){
  const s=p.stats;
  const w=OVR_WEIGHTS[p.pref];
  if(!w) return Math.round((s.attack+s.defense+s.speed+s.physical+s.passing)/5);
  let sum=0;
  for(const k of Object.keys(w)) sum+=(s[k]||0)*w[k];
  return Math.round(sum);
}
function ovrClass(ovr){ return ovr>=82?'ovr-elite':ovr>=72?'ovr-good':ovr>=60?'ovr-avg':'ovr-weak'; }
function cardTier(ovr){ return ovr>=82?'tier-elite':ovr>=72?'tier-good':ovr>=60?'tier-avg':'tier-weak'; }

// ── Canvas ──────────────────────────────────────────────────────────
const CW=900, CH=540;
const GOAL_TOP   = CH*0.35;
const GOAL_BOT   = CH*0.65;
const GOAL_DEPTH = 18;

// ── Rol Tanımları (6v6 — GK dahil) ─────────────────────────────────
const ROLES = {
  GK:{ label:'GK', label_tr:'Kaleci',       weights:{gk:.7,physical:.15,speed:.15} },
  CB:{ label:'CB', label_tr:'Stoper',       weights:{defense:.6,physical:.4} },
  FB:{ label:'FB', label_tr:'Bek',          weights:{defense:.5,speed:.5} },
  DM:{ label:'DM', label_tr:'Ön Libero',    weights:{defense:.55,passing:.45} },
  AM:{ label:'AM', label_tr:'Ofansif Orta', weights:{attack:.5,passing:.5} },
  WG:{ label:'WG', label_tr:'Kanat',        weights:{speed:.5,attack:.5} },
  ST:{ label:'ST', label_tr:'Forvet',       weights:{attack:.65,physical:.35} },
};

// Pozisyon uyumluluğu — pref → oynadığı rol → 0..1
const COMPAT = {
  GK:{GK:1},
  CB:{CB:1, FB:.85, DM:.72},
  FB:{FB:1, CB:.80, WG:.72, DM:.70},
  DM:{DM:1, CB:.75, AM:.75, FB:.70},
  AM:{AM:1, WG:.85, DM:.75, ST:.75},
  WG:{WG:1, AM:.82, ST:.80, FB:.70},
  ST:{ST:1, WG:.80, AM:.75},
};
function roleCompat(pref, role){
  if(pref===role) return 1;
  const c=COMPAT[pref]?.[role];
  if(c!=null) return c;
  return (pref==='GK'||role==='GK') ? .30 : .60;
}

// ── Dizilişler (5 alan oyuncusu + GK) ───────────────────────────────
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
// key: taktiğin imza statı — oyuncunun bu statı yüksekse taktiği daha iyi uygular
const TACTICS = {
  tiki_taka:{
    name_tr:'Tiki Taka',   key:'passing',  signature:'pass',
    passBias:.90, wingBias:.30, pressInt:.55, lineH:.16,
    counterTrig:.20, defDepth:.40, risk:.30, tempo:1.15,
    desc:'Kısa pas üçgenleri, top kontrolü, kompakt alan',
  },
  wings:{
    name_tr:'Kanat Oyunu', key:'speed',    signature:'cross',
    passBias:.58, wingBias:.95, pressInt:.55, lineH:.24,
    counterTrig:.35, defDepth:.46, risk:.45, tempo:1.20,
    desc:'Kanatları kullan, derin koş, orta yap',
  },
  counter:{
    name_tr:'Kontra Atak', key:'attack',   signature:'through',
    passBias:.45, wingBias:.55, pressInt:.35, lineH:-.08,
    counterTrig:.95, defDepth:.72, risk:.55, tempo:1.30,
    desc:'Derinde bekle, topu kapınca hızlı çık',
  },
  gegen:{
    name_tr:'Gegen Pres',  key:'physical', signature:'tackle',
    passBias:.52, wingBias:.50, pressInt:.95, lineH:.36,
    counterTrig:.55, defDepth:.28, risk:.75, tempo:1.45,
    desc:'Önde yoğun baskı, hızlı top kazanma',
  },
  park:{
    name_tr:'Otobüs Park', key:'defense',  signature:'defend',
    passBias:.42, wingBias:.28, pressInt:.18, lineH:-.22,
    counterTrig:.30, defDepth:.95, risk:.18, tempo:.85,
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
    ball:null,
    home:[], away:[],
    counter:{home:0,away:0},      // kontra süresi (sn)
    freezeT:0,                     // gol sonrası donma
    logicHz:60, lastTs:0, accum:0,
    minuteAccum:0, minuteMs:700,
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
  drawFrame();
}

async function loadPlayers(){
  const res = await fetch('./db/players.json');
  const raw = await res.json();
  G.players = raw.map(p=>({
    ...p,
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
    const gk=G.players.find(p=>p.pref==='GK');
    if(gk) G.clubRoster.add(gk.id);
    saveRoster();
  }
  const f=localStorage.getItem(LS.formation); if(f&&FORMATIONS[f]) G.formation=f;
  const l=localStorage.getItem(LS.lineup);    if(l){try{G.lineup=JSON.parse(l);}catch{G.lineup={};}}
  const t=localStorage.getItem(LS.tactic);    if(t&&TACTICS[t]) G.tactic=t;
  const w=localStorage.getItem(LS.week);      if(w) G.week=+w;
  // Eski kayıtlardan kalan geçersiz oyuncu id'lerini temizle
  const validIds=new Set(G.players.map(p=>p.id));
  for(const id of [...G.clubRoster]) if(!validIds.has(id)) G.clubRoster.delete(id);
  for(const k of Object.keys(G.lineup)) if(!validIds.has(G.lineup[k])) delete G.lineup[k];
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
  G.opponent.adaptTimer--;
  if(G.opponent.adaptTimer>0) return;
  const losing=G.sim.score.away<G.sim.score.home;
  const leading=G.sim.score.away>G.sim.score.home;
  const keys=losing?['gegen','wings','counter']:leading?['park','tiki_taka']:Object.keys(TACTICS);
  const pick=keys[0|Math.random()*keys.length];
  if(pick!==G.opponent.tactic){
    G.opponent.tactic=pick;
    addLog(`Rakip taktik değiştirdi: ${TACTICS[pick].name_tr}`,'info');
    updateScoreBar();
    for(const a of G.sim.away) applyTacticToAgent(a, TACTICS[pick]);
  }
  G.opponent.adaptTimer=30+(0|Math.random()*30);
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

// ── Yüz görseli — img/faces/{id}.png, yoksa baş harfler ──────────
function faceHTML(p, cls='sc-face'){
  const initials=p.name.split(' ').map(w=>w[0]).slice(0,2).join('');
  return `<div class="${cls}">
    <img src="img/faces/${p.id}.png" alt="" loading="lazy"
      onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">
    <span class="face-initials" style="display:none">${initials}</span>
  </div>`;
}

// FIFA tarzı mini kart HTML'i
function playerCardHTML(p, role){
  const ovr=overallRating(p);
  const isGK=p.pref==='GK';
  const stats=isGK
    ?[['KAL',p.gk],['REF',p.speed],['FİZ',p.physical]]
    :[['ATK',p.attack],['DEF',p.defense],['HIZ',p.speed],['FİZ',p.physical],['PAS',p.passing]];
  const statHTML=stats.map(([k,v])=>`<span class="sc-stat"><b>${v}</b>${k}</span>`).join('');
  return `
    <div class="sc-head">
      <span class="sc-ovr ${ovrClass(ovr)}">${ovr}</span>
      <span class="sc-pos">${role||p.pref}</span>
    </div>
    ${faceHTML(p)}
    <div class="sc-name">${p.name.split(' ').pop()}</div>
    <div class="sc-stats">${statHTML}</div>`;
}

// ── Taktik Sayfası ────────────────────────────────────────────────
function renderTaktik(){ renderPitchSlots(); renderBench(); renderSquadInfo(); }

function renderPitchSlots(){
  const cont=$('#pitchSlots'); if(!cont) return;
  cont.innerHTML='';
  for(const slot of FORMATIONS[G.formation]){
    const pid=G.lineup[slot.id];
    const player=pid?G.players.find(p=>p.id===pid):null;
    const zone=document.createElement('div');
    zone.className='slot-card'+(player?` filled ${cardTier(overallRating(player))}`:'');
    zone.style.left=`clamp(50px, ${slot.xp*100}%, calc(100% - 50px))`;
    zone.style.top=`clamp(68px, ${slot.yp*100}%, calc(100% - 68px))`;
    zone.dataset.slotId=slot.id; zone.dataset.role=slot.role;
    if(player){
      zone.innerHTML=`<button class="slot-remove">×</button>${playerCardHTML(player,slot.role)}`;
      zone.querySelector('.slot-remove').addEventListener('click',e=>{
        e.stopPropagation(); delete G.lineup[slot.id]; saveLineup(); renderTaktik(); updateFitUI();
      });
      zone.draggable=true;
      zone.addEventListener('dragstart',e=>{e.dataTransfer.setData('playerId',player.id);zone.classList.add('dragging');});
      zone.addEventListener('dragend',()=>zone.classList.remove('dragging'));
    } else {
      zone.innerHTML=`<span class="slot-role">${slot.role}</span><span class="slot-hint">sürükle</span>`;
    }
    zone.addEventListener('dragover',e=>{e.preventDefault();zone.classList.add('dragover');});
    zone.addEventListener('dragleave',()=>zone.classList.remove('dragover'));
    zone.addEventListener('drop',e=>{
      e.preventDefault(); zone.classList.remove('dragover');
      const pid2=+e.dataTransfer.getData('playerId'); if(!pid2) return;
      const p=G.players.find(x=>x.id===pid2);
      if(p && slot.role==='GK' && p.pref!=='GK'){
        if(!confirm(`${p.name} kaleci değil. Yine de yerleştir?`)) return;
      }
      // Kart karta bırakıldıysa yer değiştir
      const prevPid=G.lineup[slot.id];
      let oldSlot=null;
      for(const k of Object.keys(G.lineup)) if(G.lineup[k]===pid2){ oldSlot=k; delete G.lineup[k]; }
      G.lineup[slot.id]=pid2;
      if(prevPid && oldSlot) G.lineup[oldSlot]=prevPid;
      saveLineup(); renderTaktik(); updateFitUI();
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
    card.className=`slot-card bench filled ${cardTier(overallRating(p))}`;
    card.draggable=true; card.dataset.playerId=p.id;
    card.innerHTML=playerCardHTML(p);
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
      const fit=roleCompat(player.pref,slot.role);
      const fitTxt=fit>=1?'':fit>=.75?' ~':' !';
      row.innerHTML=`<span class="sir-pos">${slot.role}</span>
        <span class="sir-name">${player.name}${fitTxt}</span>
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
  const tac=TACTICS[G.tactic];
  let sum=0,cnt=0;
  for(const sl of lineup){
    if(!sl.player) continue;
    const w=ROLES[sl.role]?.weights||{}; let s=0;
    for(const k of Object.keys(w)) s+=(sl.player[k]||0)*w[k];
    // Pozisyon uyumu + taktik imza statı
    const compat=roleCompat(sl.player.pref,sl.role);
    const tacAff=(sl.player[tac.key]||50)/100;
    sum += s*(.6+.4*compat) * (.85+.3*tacAff);
    cnt++;
  }
  const score=cnt?clamp(sum/cnt/95,0,1):0;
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
    card.innerHTML=`${faceHTML(p,'tr-face')}
      <div class="pc-ovr-badge ${ovrClass(ovr)}">${ovr}</div>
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
  return FORMATIONS[G.formation].every(s=>{
    const id=G.lineup[s.id];
    return id && G.players.some(p=>p.id===id);
  });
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
// MAÇ KURULUMU
// ═══════════════════════════════════════════════════════════════════
const canvas=$('#pitchCanvas');
const ctx=canvas.getContext('2d');

function startMatch(){
  if(!isLineupReady()){alert('Tüm 6 pozisyonu (GK dahil) doldur!');return;}
  try{
    buildOpponent();
    resetSim();
  }catch(err){
    console.error('Maç kurulumu hatası:',err);
    alert('Maç başlatılamadı: '+err.message);
    return;
  }
  G.sim.running=true; G.sim.paused=false;
  addLog('Maç başladı!','info');
  G.sim.lastTs=performance.now();
  requestAnimationFrame(gameLoop);
}
function pauseMatch(){
  if(!G.sim.running) return;
  G.sim.paused=!G.sim.paused;
  addLog(G.sim.paused?'Duraklatıldı.':'Devam.','info');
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
  s.accum=0; s.minuteAccum=0; s.freezeT=0;
  s.counter={home:0,away:0};
  s.ball=makeBall();
  initAgents();
  kickoff('home');
  updateMatchStats();
  renderLineups();
  updateScoreBar();
}

function makeBall(){
  return {
    x:CW/2,y:CH/2, vx:0,vy:0, friction:.93,
    owner:null,               // taşıyan ajan
    phase:'loose',            // carried | pass | shot | loose
    receiver:null,            // pasın hedef oyuncusu
    lastKicker:null, noPickupT:0,
    shot:null,                // {outcome:'goal'|'save'|'miss', shooter, team}
  };
}

// ── Ajan oluşturma — etkin statlar burada hesaplanır ──────────────
function initAgents(){
  const s=G.sim;
  const slots=FORMATIONS[G.formation];
  const homeLineup=getHomeLineup();
  s.home=slots.map((sl,i)=>{
    const px=sl.xp*CW*0.84+20, py=sl.yp*CH;
    return makeAgent(sl.role,sl.id,px,py,homeLineup[i].player,'home',TACTICS[G.tactic]);
  });
  s.away=slots.map((sl,i)=>{
    const px=CW-(sl.xp*CW*0.84+20), py=sl.yp*CH;
    return makeAgent(sl.role,'A'+sl.id,px,py,G.opponent.lineup[i].player,'away',TACTICS[G.opponent.tactic]);
  });
}

function makeAgent(role,slotId,sx,sy,ref,team,tac){
  const compat=roleCompat(ref.pref,role);
  // Pozisyon uyumsuzluğu etkin statları düşürür (uyum 1.0 → tam stat)
  const m=.72+.28*compat;
  const eff={
    attack:  ref.attack*m,  defense: ref.defense*m,
    speed:   ref.speed*(.85+.15*compat),   // hız daha az etkilenir
    physical:ref.physical,  passing: ref.passing*m,
    gk:      ref.gk*(role==='GK'?1:.5),
  };
  const a={
    role, slotId, team, ref, compat,
    dir: team==='home'?1:-1,
    x:sx,y:sy, vx:0,vy:0, rx:sx,ry:sy,
    tx:sx,ty:sy,
    hx:sx,hy:sy,        // taktik çapa (anchor)
    eff,
    // türetilmiş yetenekler
    pace: 105+eff.speed*1.35,
    control: eff.passing*.45+eff.attack*.30+eff.speed*.25,
    vision:  eff.passing*.70+eff.attack*.30,
    dribble: eff.speed*.45+eff.attack*.35+eff.passing*.20,
    defendPow: eff.defense*.60+eff.physical*.40,
    stamina:100,
    state:'idle',
    thinkCd:rand(0,.3), decideCd:0,
    run:null, runCd:rand(1,4),
    stunT:0, burstT:0, tackleCd:0, shieldT:0, dribbleCd:0,
    markTarget:null, pressing:false,
  };
  applyTacticToAgent(a,tac);
  return a;
}

// Taktik imza statı — oyuncu taktiğe yatkınsa ilgili eylemleri daha iyi yapar
function applyTacticToAgent(a,tac){
  const aff=(a.ref[tac.key]||50)/100;
  a.tacBonus=.86+.28*aff;        // 0.86 – 1.14
  a.tac=tac;
}

function teamOf(a){ return a.team==='home'?G.sim.home:G.sim.away; }
function oppOf(a){ return a.team==='home'?G.sim.away:G.sim.home; }
function tacticOf(team){ return team==='home'?TACTICS[G.tactic]:TACTICS[G.opponent.tactic]; }
function goalXFor(team){ return team==='home'?CW-6:6; }      // hücum edilen kale
function ownGoalX(team){ return team==='home'?6:CW-6; }

// ── Kickoff ────────────────────────────────────────────────────────
function kickoff(team){
  const s=G.sim;
  // Herkes başlangıç dizilişine
  const slots=FORMATIONS[G.formation];
  s.home.forEach((p,i)=>{ p.x=slots[i].xp*CW*0.84+20; p.y=slots[i].yp*CH; p.rx=p.x; p.ry=p.y; resetAgentState(p); });
  s.away.forEach((p,i)=>{ p.x=CW-(slots[i].xp*CW*0.84+20); p.y=slots[i].yp*CH; p.rx=p.x; p.ry=p.y; resetAgentState(p); });
  const arr=team==='home'?s.home:s.away;
  const order=['AM','DM','ST','WG','FB','CB'];
  const starter=arr.filter(p=>p.role!=='GK')
    .sort((a,b)=>order.indexOf(a.role)-order.indexOf(b.role))[0];
  const b=s.ball;
  b.x=CW/2; b.y=CH/2; b.vx=0; b.vy=0; b.phase='loose'; b.owner=null; b.receiver=null; b.lastKicker=null; b.shot=null;
  if(starter){ starter.x=CW/2-starter.dir*14; starter.y=CH/2; starter.rx=starter.x; starter.ry=starter.y; gainPossession(starter); }
}
function resetAgentState(p){
  p.vx=0;p.vy=0;p.tx=p.x;p.ty=p.y;
  p.state='idle';p.run=null;p.stunT=0;p.burstT=0;p.shieldT=0;p.dribbleCd=0;
  p.decideCd=rand(.1,.4);p.thinkCd=rand(0,.3);
  p.markTarget=null;p.pressing=false;
}

function gainPossession(p){
  const b=G.sim.ball;
  const prevTeam=b.owner?.team ?? b.lastKicker?.team ?? null;
  b.owner=p; b.phase='carried'; b.receiver=null; b.shot=null;
  b.x=p.x; b.y=p.y; b.vx=0; b.vy=0;
  p.decideCd=rand(.15,.35);
  // Top kazanımı → kontra tetiklenir mi?
  if(prevTeam && prevTeam!==p.team){
    const tac=tacticOf(p.team);
    if(tac.counterTrig>.5){
      G.sim.counter[p.team]=2.8;
      const prog=p.team==='home'?p.x/CW:(CW-p.x)/CW;
      if(prog<.4 && tac.counterTrig>.75) addLog('Kontra fırsatı!','info');
    }
  }
}
function releaseBall(){
  const b=G.sim.ball;
  if(b.owner){ b.lastKicker=b.owner; b.noPickupT=.35; }
  b.owner=null; b.receiver=null;
}

// ═══════════════════════════════════════════════════════════════════
// GAME LOOP
// ═══════════════════════════════════════════════════════════════════
function gameLoop(ts){
  if(!G.sim.running||G.sim.paused) return;
  // rAF zaman damgası kare başıdır; performance.now()'dan küçük olabilir → negatif dt engelle
  let raw=ts-G.sim.lastTs; G.sim.lastTs=ts;
  if(!isFinite(raw)||raw<0) raw=0;
  const dt=Math.min(raw,50)*G.sim.speed;
  G.sim.accum+=dt; G.sim.minuteAccum+=dt;
  const stepMs=1000/G.sim.logicHz;
  try{
    while(G.sim.accum>=stepMs){ logicTick(stepMs/1000); G.sim.accum-=stepMs; }
  }catch(err){
    console.error('Simülasyon hatası:',err);
    addLog('⚠ Simülasyon hatası: '+err.message,'info');
    G.sim.running=false;
    return;
  }
  while(G.sim.minuteAccum>=G.sim.minuteMs){
    G.sim.minute++; G.sim.minuteAccum-=G.sim.minuteMs;
    $('#matchMinute').textContent=`${G.sim.minute}'`;
    if(G.sim.minute>=G.sim.maxMin){endMatch();return;}
    opponentAdapt();
  }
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
  if(s.freezeT>0){ s.freezeT-=dt; return; }

  for(const t of ['home','away']) if(s.counter[t]>0) s.counter[t]-=dt;

  // Savunma görev ataması (takım seviyesi)
  const owner=s.ball.owner;
  if(owner){
    assignDefense(owner.team==='home'?s.away:s.home, owner);
  }

  updateAnchors(s.home,'home');
  updateAnchors(s.away,'away');

  // Bireysel düşünme
  for(const p of [...s.home,...s.away]){
    if(p.stunT>0){ p.stunT-=dt; p.state='stun'; continue; }
    if(p.burstT>0) p.burstT-=dt;
    if(p.tackleCd>0) p.tackleCd-=dt;
    if(p.dribbleCd>0) p.dribbleCd-=dt;
    if(p.runCd>0) p.runCd-=dt;
    if(p.run){ p.run.ttl-=dt; if(p.run.ttl<=0) p.run=null; }
    if(s.ball.owner===p){
      p.decideCd-=dt;
      if(p.role==='GK') thinkGK(p,oppOf(p));
      else thinkCarrier(p,dt);
    } else {
      p.thinkCd-=dt;
      if(p.thinkCd<=0){ thinkOffBall(p); p.thinkCd=rand(.25,.45); }
    }
  }

  separatePlayers([...s.home,...s.away]);
  for(const p of [...s.home,...s.away]) moveAgent(p,dt);
  updateBall(dt);
  staminaTick(dt);
}

// ═══════════════════════════════════════════════════════════════════
//  TAŞIYICI AI — tara, puanla, karar ver
// ═══════════════════════════════════════════════════════════════════
function thinkCarrier(p,dt){
  const s=G.sim;
  const mates=teamOf(p), opps=oppOf(p);
  const tac=p.tac;

  // Baskı analizi — her tik (kaçış refleksi için)
  const presser=nearestOpp(p,opps);
  const pressure=presser?dist(p.x,p.y,presser.x,presser.y):999;

  if(p.decideCd>0){
    // Karar arası: sürükleme hedefine devam, çok sıkışırsa erken karar
    if(pressure<22) p.decideCd=Math.min(p.decideCd,.05);
    return;
  }

  // ── SAHAYA BAKIŞ ──
  // Vizyon düşükse en iyi seçeneği görememe ihtimali (scan kalitesi)
  const options=[];
  const progress=p.team==='home'?p.x/CW:(CW-p.x)/CW;
  const goalX=goalXFor(p.team), goalY=CH/2;
  const counter=s.counter[p.team]>0;

  // 1) ŞUT
  const shot=evalShot(p,opps,goalX,goalY,pressure);
  if(shot) options.push(shot);

  // 2) PASLAR (normal + ara pas / koşuya ölçülü pas)
  for(const opt of evalPasses(p,mates,opps,progress,counter)) options.push(opt);

  // 3) ÇALIM — yolum kapalıysa ve yakın zamanda denemediysem
  if(presser && pressure<42 && p.dribbleCd<=0
     && (presser.x-p.x)*p.dir>-14){          // rakip önümde (kale tarafında)
    const drb=evalDribble(p,presser,progress,tac);
    if(drb) options.push(drb);
  }

  // 4) TOP SÜR — boş alana taşı
  options.push(evalCarry(p,opps,goalX,pressure,tac));

  // 5) ORTA — kanattan ceza sahasına
  const wide=Math.abs(p.y-CH/2)>CH*.26;
  if(wide && progress>.60){
    const cross=evalCross(p,mates,opps,goalX,tac);
    if(cross) options.push(cross);
  }

  // 6) TOPU KORU / UZAKLAŞTIR
  if(pressure<40){
    options.push({type:'hold', utility:6+p.eff.physical*.06});
  }
  if(progress<.28 && pressure<30){
    options.push({type:'clear', utility:10+(30-pressure)*.8*(tac.defDepth)});
  }

  // ── VİZYONA GÖRE SEÇENEK ELEME ──
  // Zayıf vizyonlu oyuncu en iyi seçeneği göremeyebilir
  options.sort((a,b)=>b.utility-a.utility);
  const seeN=clamp(2+Math.floor(p.vision/22),2,6);
  const seen=options.slice(0,seeN);
  // Gürültü: kompozür (pas+taktik uyum) yüksekse daha isabetli seçer
  const noise=(1-clamp(p.eff.passing/130,.3,.75));
  for(const o of seen) o.utility+=randn()*8*noise;
  seen.sort((a,b)=>b.utility-a.utility);
  const pick=seen[0];

  p.decideCd=clamp(.5-p.vision*.002,.22,.5)/tac.tempo;
  executeAction(p,pick,opps,mates);
}

function nearestOpp(p,opps){
  let best=null,bd=1e9;
  for(const o of opps){ if(o.role==='GK') continue; const d=dist(p.x,p.y,o.x,o.y); if(d<bd){bd=d;best=o;} }
  return best;
}

// ── ŞUT DEĞERLENDİRME ────────────────────────────────────────────
function evalShot(p,opps,goalX,goalY,pressure){
  const d=dist(p.x,p.y,goalX,goalY);
  if(d>320) return null;
  const progress=p.team==='home'?p.x/CW:(CW-p.x)/CW;
  if(progress<.48) return null;

  const aF=clamp(1-Math.abs(Math.atan2(p.y-goalY, Math.abs(goalX-p.x)))/1.35,.10,1);
  const distFactor=clamp(1-d/300,.05,1);
  const blockers=opps.filter(o=>o.role!=='GK'&&ptLineDist(o.x,o.y,p.x,p.y,goalX,goalY)<20).length;
  const gk=opps.find(o=>o.role==='GK');
  const gkQ=gk?clamp(gk.eff.gk/100,.3,1):.5;

  let xg=.05+distFactor*.34+aF*.24+(p.eff.attack/100)*.14;
  xg*=Math.pow(.66,blockers);
  xg*=(1-gkQ*.45);
  if(pressure<25) xg*=.85;
  xg=clamp(xg,.02,.7);

  const roleBias={ST:1.3,WG:1.05,AM:1.05,DM:.7,FB:.55,CB:.5,GK:.3}[p.role]??1;
  const utility=xg*185*roleBias*(.85+p.tac.risk*.4);
  return {type:'shot',utility,xg,blockers,gk,goalX,goalY};
}

// ── PAS DEĞERLENDİRME ────────────────────────────────────────────
function evalPasses(p,mates,opps,myProgress,counter){
  const out=[];
  const tac=p.tac;
  for(const m of mates){
    if(m===p) continue;
    // Hedef nokta: koşudaki oyuncuya koşusunun önü, diğerine ayağı
    const lead=m.run?{x:m.run.tx,y:m.run.ty}:leadPoint(m);
    const isThrough=!!m.run;
    const d=dist(p.x,p.y,lead.x,lead.y);
    if(d<26||d>440) continue;
    if(m.role==='GK'&&myProgress>.35) continue;   // kaleciye sadece geri oynanır

    // Pas hattı analizi
    let laneRisk=0;
    for(const o of opps){
      const pld=ptLineDist(o.x,o.y,p.x,p.y,lead.x,lead.y);
      if(pld<16) laneRisk+=1;
      else if(pld<30) laneRisk+=.35;
    }
    // Alıcı üstündeki baskı
    const recvPress=opps.filter(o=>o.role!=='GK'&&dist(o.x,o.y,lead.x,lead.y)<45).length;

    // İlerleme kazancı
    const mProg=p.team==='home'?lead.x/CW:(CW-lead.x)/CW;
    const gain=mProg-myProgress;

    // Başarı tahmini — pas statı + mesafe + hat riski
    const skill=p.eff.passing/100;
    let prob=clamp(.58+skill*.38-d/1000-laneRisk*.17-(isThrough?.12:0),.12,.96);
    if(tac.signature==='pass') prob=clamp(prob*p.tacBonus,.12,.97);
    if(tac.signature==='through'&&isThrough) prob=clamp(prob*p.tacBonus,.12,.95);

    // Fayda
    let u=18;
    u+=gain*90*(counter?1.5:1);
    u-=laneRisk*14;
    u-=recvPress*9;
    u+=(m.eff.attack/100)*8;
    u+=prob*22;
    if(isThrough) u+=16+tac.risk*22;                 // arkaya koşuya pas değerli
    if(gain<-.05) u-=10*(1-tac.passBias);            // geri pas — pas takımı için sorun değil
    u*=lerp(.75,1.15,tac.passBias);
    if(tac.wingBias>.6&&Math.abs(lead.y-CH/2)>CH*.25) u+=8;

    out.push({type:isThrough?'through':'pass',utility:u,target:m,point:lead,prob,d});
  }
  return out;
}
function leadPoint(m){
  // Hareket halindeki oyuncunun biraz önü
  const sp=Math.hypot(m.vx,m.vy);
  if(sp<20) return {x:m.x,y:m.y};
  const t=.35;
  return {x:clamp(m.x+m.vx*t,15,CW-15),y:clamp(m.y+m.vy*t,15,CH-15)};
}

// ── ÇALIM DEĞERLENDİRME ──────────────────────────────────────────
function evalDribble(p,defender,progress,tac){
  const prob=dribbleProb(p,defender,tac);
  let u=5+prob*36;
  u+=({WG:12,ST:6,AM:6,DM:-4,FB:-8,CB:-12,GK:-30}[p.role]??0);
  u+=tac.risk*18;
  u+=progress>.5?8:-4;          // hücum sahasında çalım daha değerli
  return {type:'dribble',utility:u,defender,prob};
}
function dribbleProb(p,defender,tac){
  let prob=.32+(p.dribble-defender.defendPow)*.0055+tac.risk*.06;
  if(defender.stunT>0) prob+=.25;
  return clamp(prob,.08,.85);
}

// ── TOP SÜRME DEĞERLENDİRME ──────────────────────────────────────
function evalCarry(p,opps,goalX,pressure,tac){
  // Önümdeki alan ne kadar boş?
  const dir=p.dir;
  let space=999;
  for(const o of opps){
    if(o.role==='GK') continue;
    const dx=(o.x-p.x)*dir;
    if(dx>0&&dx<130&&Math.abs(o.y-p.y)<60) space=Math.min(space,dx);
  }
  let u=14+clamp(space,0,130)*.14;
  u-=pressure<30?12:0;
  u+=(p.eff.speed/100)*10;
  if(tac.wingBias>.6&&Math.abs(p.y-CH/2)>CH*.22) u+=6;
  return {type:'carry',utility:u,space};
}

// ── ORTA DEĞERLENDİRME ───────────────────────────────────────────
function evalCross(p,mates,opps,goalX,tac){
  const targets=mates.filter(m=>m!==p&&['ST','AM','WG'].includes(m.role)
    &&Math.abs(m.x-goalX)<CW*.3);
  if(!targets.length) return null;
  const boxOpps=opps.filter(o=>o.role!=='GK'&&Math.abs(o.x-goalX)<CW*.22).length;
  let u=16+targets.length*8-boxOpps*5;
  u*=lerp(.7,1.35,tac.wingBias);
  if(tac.signature==='cross') u*=p.tacBonus;
  return {type:'cross',utility:u,targets};
}

// ═══════════════════════════════════════════════════════════════════
// EYLEM UYGULAMA
// ═══════════════════════════════════════════════════════════════════
function executeAction(p,act,opps,mates){
  switch(act.type){
    case 'shot':    doShot(p,act,opps); break;
    case 'pass':
    case 'through': doPass(p,act); break;
    case 'dribble': doDribble(p,act); break;
    case 'carry':   doCarry(p,act,opps); break;
    case 'cross':   doCross(p,act); break;
    case 'hold':    doHold(p,opps); break;
    case 'clear':   doClear(p); break;
  }
}

// ŞUT — sonuç ön hesaplanır, top gerçekten kaleye gider
function doShot(p,act,opps){
  const s=G.sim;
  const {xg,gk}=act;
  const team=p.team;
  s.shots[team]++; s.xg[team]+=xg;

  // Bloklanma — hattaki her savunmacı şansı
  const blocked=act.blockers>0 && Math.random()<clamp(.22*act.blockers*(tacticOf(team==='home'?'away':'home').signature==='defend'?1.3:1),0,.65);
  const name=p.ref.name.split(' ')[0];

  if(blocked){
    addLog(`${name} şut çekti — bloklandı!`,'info');
    const ang=Math.atan2(p.y-act.goalY,p.x-act.goalX)+randn()*.5;
    releaseBall();
    s.ball.vx=Math.cos(ang)*rand(90,150); s.ball.vy=Math.sin(ang)*rand(90,150);
    s.ball.phase='loose'; s.ball.friction=.92;
    return;
  }

  // İsabet: atak statı + baskı
  const onTarget=Math.random()<clamp(.48+p.eff.attack*.004,.3,.9);
  let outcome;
  if(!onTarget) outcome='miss';
  else {
    const gkQ=gk?clamp(gk.eff.gk/100,.3,1):.5;
    const saveProb=clamp((.76-xg*1.15)*(.5+gkQ*.58),.05,.85);
    outcome=Math.random()<saveProb?'save':'goal';
  }

  // Hedef nokta
  let ty;
  if(outcome==='miss'){
    ty=Math.random()<.5?GOAL_TOP-rand(15,55):GOAL_BOT+rand(15,55);
  } else {
    ty=rand(GOAL_TOP+8,GOAL_BOT-8);
  }
  addLog(`${name} şut! (xG ${xg.toFixed(2)})`,'shot');
  const ang=Math.atan2(ty-p.y,act.goalX-p.x);
  releaseBall();
  s.ball.vx=Math.cos(ang)*rand(420,520); s.ball.vy=Math.sin(ang)*rand(420,520);
  s.ball.phase='shot'; s.ball.friction=.985;
  s.ball.shot={outcome,shooter:p,team,gk};
  // GK tepkisi
  if(gk){ gk.tx=ownGoalX(gk.team)+gk.dir*8; gk.ty=clamp(ty,GOAL_TOP+6,GOAL_BOT-6); gk.state='gk_dive'; }
}

// PAS — açı hatası stat'a bağlı; araya girme fizikten doğal çıkar
function doPass(p,act){
  const s=G.sim;
  const {target,point,d}=act;
  const skill=clamp(p.eff.passing/100*(p.tac.signature==='pass'?p.tacBonus:1),.2,1.1);
  // Açı hatası: kötü pasör + uzun mesafe = dağılan pas
  const err=randn()*(1.05-skill*.85)*(.10+d/1400);
  const ang=Math.atan2(point.y-p.y,point.x-p.x)+err;
  const spd=clamp(190+d*.85,210,470);
  const isThrough=act.type==='through';
  if(isThrough) addLog(`${p.ref.name.split(' ')[0]} arkaya pas → ${target.ref.name.split(' ')[0]}`,'pass');
  releaseBall();
  s.ball.vx=Math.cos(ang)*spd; s.ball.vy=Math.sin(ang)*spd;
  s.ball.phase='pass'; s.ball.friction=isThrough?.955:.94;
  s.ball.receiver=target;
  // Alıcı topa hareketlenir
  target.state='receive';
  target.tx=point.x; target.ty=point.y;
  target.thinkCd=Math.max(target.thinkCd,.3);
}

// ÇALIM — kazanırsa hız patlaması, kaybederse top savunmacıda
function doDribble(p,act){
  const s=G.sim;
  const {defender,prob}=act;
  const name=p.ref.name.split(' ')[0];
  p.dribbleCd=2.2;
  if(Math.random()<prob){
    addLog(`${name} çalımla geçti! ⚡`,'tackle');
    // Savunmacının yanından patlama
    const side=Math.sign(p.y-defender.y)||(Math.random()<.5?1:-1);
    p.burstT=.75;
    p.tx=clamp(p.x+p.dir*80,15,CW-15);
    p.ty=clamp(defender.y+side*45,15,CH-15);
    defender.stunT=.85;
    p.state='dribble';
    p.decideCd=Math.max(p.decideCd,.45);
  } else {
    addLog(`${name} çalım denedi — ${defender.ref.name.split(' ')[0]} topu aldı`,'tackle');
    releaseBall();
    // Top savunmacının önüne düşer
    s.ball.x=lerp(p.x,defender.x,.6); s.ball.y=lerp(p.y,defender.y,.6);
    s.ball.vx=defender.dir*rand(30,60)+randn()*20; s.ball.vy=randn()*30;
    s.ball.phase='loose'; s.ball.noPickupT=0; s.ball.lastKicker=p;
    p.stunT=.4;
  }
}

// TOP SÜR — boş koridora yönel
function doCarry(p,act,opps){
  const dir=p.dir;
  // 5 yön dene: kaleye doğru ± açılar, en boş olanı seç
  const goalY=CH/2;
  const baseAng=Math.atan2(goalY-p.y,goalXFor(p.team)-p.x);
  let best=null,bestScore=-1e9;
  for(const off of [-.7,-.35,0,.35,.7]){
    const a=baseAng+off;
    const tx=clamp(p.x+Math.cos(a)*90,15,CW-15);
    const ty=clamp(p.y+Math.sin(a)*90,15,CH-15);
    let minOpp=999;
    for(const o of opps){ if(o.role!=='GK') minOpp=Math.min(minOpp,ptLineDist(o.x,o.y,p.x,p.y,tx,ty)); }
    const prog=(tx-p.x)*dir;
    const score=Math.min(minOpp,80)+prog*.5;
    if(score>bestScore){bestScore=score;best={tx,ty};}
  }
  p.tx=best.tx; p.ty=best.ty; p.state='carry';
}

// ORTA — ceza sahasına uçur, ST/AM oraya koşar
function doCross(p,act){
  const s=G.sim;
  const goalX=goalXFor(p.team);
  const t=act.targets.sort((a,b)=>dist(a.x,a.y,goalX,CH/2)-dist(b.x,b.y,goalX,CH/2))[0];
  const lx=goalX-p.dir*rand(45,90);
  const ly=CH/2+randn()*45;
  addLog(`${p.ref.name.split(' ')[0]} ortaya açtı!`,'pass');
  const skill=clamp(p.eff.passing/100*(p.tac.signature==='cross'?p.tacBonus:1),.2,1.1);
  const err=randn()*(1-skill*.7)*.22;
  const ang=Math.atan2(ly-p.y,lx-p.x)+err;
  const d=dist(p.x,p.y,lx,ly);
  releaseBall();
  s.ball.vx=Math.cos(ang)*(240+d*.5); s.ball.vy=Math.sin(ang)*(240+d*.5);
  s.ball.phase='pass'; s.ball.friction=.95; s.ball.receiver=t;
  t.state='receive'; t.tx=lx; t.ty=ly; t.run={tx:lx,ty:ly,ttl:1.4};
}

// TOPU KORU — presçiden uzağa döner, destek bekler
function doHold(p,opps){
  const o=nearestOpp(p,opps);
  if(o){
    const ang=Math.atan2(p.y-o.y,p.x-o.x);
    p.tx=clamp(p.x+Math.cos(ang)*26,15,CW-15);
    p.ty=clamp(p.y+Math.sin(ang)*26,15,CH-15);
  }
  p.state='hold'; p.shieldT=.4;
}

// UZAKLAŞTIR — kendi sahasından uzun top
function doClear(p){
  const s=G.sim;
  addLog(`${p.ref.name.split(' ')[0]} uzaklaştırdı`,'info');
  const ang=Math.atan2(randn()*CH*.3, p.dir*CW*.5);
  releaseBall();
  s.ball.vx=Math.cos(ang)*rand(300,400); s.ball.vy=Math.sin(ang)*rand(120,200)*(Math.random()<.5?-1:1)*.4;
  s.ball.phase='loose'; s.ball.friction=.965;
}

// ═══════════════════════════════════════════════════════════════════
// TOPSUZ OYUNCU AI
// ═══════════════════════════════════════════════════════════════════
function thinkOffBall(p){
  const s=G.sim;
  const b=s.ball;
  const mates=teamOf(p), opps=oppOf(p);

  if(p.role==='GK'){ thinkGK(p,opps); return; }

  const myTeamHasBall=b.owner&&b.owner.team===p.team;
  const oppHasBall=b.owner&&b.owner.team!==p.team;

  // ── TOP SERBEST / PAS YOLDA ──
  if(!b.owner){
    // Pas bana geliyorsa karşıla
    if(b.receiver===p){
      const meet=predictBallMeet(p,b);
      p.tx=meet.x; p.ty=meet.y; p.state='receive'; return;
    }
    // En yakın 2 oyuncu topa gider
    const all=[...mates,...opps].filter(q=>q.role!=='GK');
    all.sort((a,c)=>dist(a.x,a.y,b.x,b.y)-dist(c.x,c.y,b.x,b.y));
    if(all.indexOf(p)<2||dist(p.x,p.y,b.x,b.y)<90){
      const meet=predictBallMeet(p,b);
      p.tx=meet.x; p.ty=meet.y; p.state='chase'; return;
    }
    // Diğerleri şekle döner
    p.tx=p.hx; p.ty=p.hy; p.state='shape'; return;
  }

  // ── HÜCUM: TAKIMIM TOPTA ──
  if(myTeamHasBall){
    thinkAttackSupport(p,b.owner,mates,opps);
    return;
  }

  // ── SAVUNMA ──
  if(oppHasBall){
    thinkDefend(p,b.owner,mates,opps);
    return;
  }
}

// Topun ilerisinde karşılama noktası tahmini
function predictBallMeet(p,b){
  let bx=b.x,by=b.y,bvx=b.vx,bvy=b.vy;
  for(let i=0;i<30;i++){
    const t=i*.05;
    const px2=bx+bvx*t*Math.pow(.94,i);
    const py2=by+bvy*t*Math.pow(.94,i);
    if(dist(p.x,p.y,px2,py2)<p.pace*t*1.05)
      return {x:clamp(px2,10,CW-10),y:clamp(py2,10,CH-10)};
  }
  return {x:clamp(bx+bvx*.5,10,CW-10),y:clamp(by+bvy*.5,10,CH-10)};
}

// ── HÜCUM DESTEĞİ: boş alan bul, arkaya koş, oyun kur ─────────────
function thinkAttackSupport(p,carrier,mates,opps){
  const s=G.sim;
  const tac=p.tac;
  const dir=p.dir;
  const progress=p.team==='home'?carrier.x/CW:(CW-carrier.x)/CW;
  const buildup=progress<.38;
  const counter=s.counter[p.team]>0;

  // Aktif koşum varsa devam
  if(p.run){ p.tx=p.run.tx; p.ty=p.run.ty; p.state='run'; return; }

  // ── ARKAYA KOŞU tetikleme ──
  const runnerRole=['ST','WG'].includes(p.role)||(p.role==='AM'&&tac.risk>.45)||(p.role==='FB'&&tac.wingBias>.7);
  if(runnerRole && p.runCd<=0 && progress>.34 && p.stamina>25){
    const carrierCalm=nearestOppDist(carrier,opps)>28;   // taşıyıcı kafasını kaldırabiliyor mu
    const desire=(.16+p.eff.speed*.0016+p.eff.attack*.0012)
      *(.7+tac.risk*.7)*(counter?1.9:1)*(carrierCalm?1.25:.6);
    if(Math.random()<desire){
      const lastDef=lastDefenderX(p.team,opps);
      const txm=p.team==='home'?clamp(lastDef+45,CW*.55,CW*.92):clamp(lastDef-45,CW*.08,CW*.45);
      const ty=clamp(lerp(p.y,CH/2,.35)+randn()*55,30,CH-30);
      p.run={tx:txm,ty,ttl:rand(1.8,2.6)};
      p.runCd=rand(4,8)*(counter?.5:1);
      p.tx=txm; p.ty=ty; p.state='run';
      return;
    }
  }

  // ── OYUN KURMA (kendi sahamızda) ──
  if(buildup){
    if(p.role==='DM'){ // kısa aç, açı ver
      p.tx=clamp(carrier.x+dir*40,20,CW-20);
      p.ty=clamp(lerp(carrier.y,CH/2,.5)+randn()*30,25,CH-25);
      p.state='support'; return;
    }
    if(p.role==='FB'||p.role==='WG'){ // genişle
      p.tx=clamp(p.hx+dir*20,20,CW-20);
      p.ty=p.hy<CH/2?CH*.12:CH*.88;
      p.state='support'; return;
    }
    if(p.role==='CB'){ // açıl, pas açısı oluştur
      p.tx=clamp(p.hx,20,CW-20);
      p.ty=clamp(p.hy+(p.hy<CH/2?-30:30),25,CH-25);
      p.state='support'; return;
    }
  }

  // ── DESTEK NOKTASI ARAMA — pas hattı açık boş alan bul ──
  const d=dist(p.x,p.y,carrier.x,carrier.y);
  if(d<220){
    const pt=bestSupportPoint(p,carrier,mates,opps);
    p.tx=pt.x; p.ty=pt.y; p.state='support';
  } else {
    // Şekle göre ilerle (top tarafına kaydır)
    p.tx=clamp(p.hx,20,CW-20);
    p.ty=clamp(lerp(p.hy,carrier.y,.25),20,CH-20);
    p.state='shape';
  }
}

function nearestOppDist(p,opps){
  let bd=1e9;
  for(const o of opps){ if(o.role==='GK')continue; bd=Math.min(bd,dist(p.x,p.y,o.x,o.y)); }
  return bd;
}
function lastDefenderX(team,opps){
  // Hücum yönündeki en derin rakip alan oyuncusu
  const xs=opps.filter(o=>o.role!=='GK').map(o=>o.x);
  if(!xs.length) return CW/2;
  return team==='home'?Math.max(...xs):Math.min(...xs);
}

// Aday noktalar örnekle: pas hattı açık + boş + ileri = iyi destek
function bestSupportPoint(p,carrier,mates,opps){
  const dir=p.dir;
  let best={x:p.hx,y:p.hy},bestScore=-1e9;
  for(let i=0;i<7;i++){
    const ang=(i/7)*Math.PI*2;
    const r=rand(55,110);
    const cx=i===0?p.hx:clamp(carrier.x+Math.cos(ang)*r,20,CW-20);
    const cy=i===0?p.hy:clamp(carrier.y+Math.sin(ang)*r,20,CH-20);
    // rolün bölgesinden çok uzaklaşma
    if(dist(cx,cy,p.hx,p.hy)>150) continue;
    let score=0;
    // pas hattı açık mı
    let lane=999;
    for(const o of opps){ if(o.role!=='GK') lane=Math.min(lane,ptLineDist(o.x,o.y,carrier.x,carrier.y,cx,cy)); }
    score+=clamp(lane,0,50);
    // boşluk
    let near=999;
    for(const o of opps){ if(o.role!=='GK') near=Math.min(near,dist(o.x,o.y,cx,cy)); }
    score+=clamp(near,0,60)*.5;
    // ilerleme
    score+=(cx-carrier.x)*dir*.30;
    // takım arkadaşlarından ayrış
    for(const m of mates){ if(m!==p&&dist(m.x,m.y,cx,cy)<45) score-=25; }
    if(score>bestScore){bestScore=score;best={x:cx,y:cy};}
  }
  return best;
}

// ═══════════════════════════════════════════════════════════════════
// SAVUNMA AI — pres ataması + adam markajı + hat
// ═══════════════════════════════════════════════════════════════════
function assignDefense(defTeam,carrier){
  const tac=tacticOf(defTeam[0].team);
  // Presçi seçimi: mesafe / rol istekliliği
  const willing={ST:.7,WG:.85,AM:.95,DM:1.15,FB:1.0,CB:.85,GK:0};
  const cands=defTeam.filter(q=>q.role!=='GK'&&q.stunT<=0&&q.stamina>15);
  cands.sort((a,b)=>
    dist(a.x,a.y,carrier.x,carrier.y)/(willing[a.role]||1)
   -dist(b.x,b.y,carrier.x,carrier.y)/(willing[b.role]||1));
  const nPress=tac.pressInt>.8?2:1;
  defTeam.forEach(q=>q.pressing=false);
  cands.slice(0,nPress).forEach(q=>{
    // Pres menzili taktiğe bağlı
    const range=60+tac.pressInt*160;
    if(dist(q.x,q.y,carrier.x,carrier.y)<range) q.pressing=true;
  });
  // Adam markajı ataması — kaleye en yakın tehlikeli rakipler önce
  const attackers=oppOf(defTeam[0]).filter(o=>o!==carrier&&o.role!=='GK');
  const og=ownGoalX(defTeam[0].team);
  attackers.sort((a,b)=>Math.abs(a.x-og)-Math.abs(b.x-og));
  const markers=defTeam.filter(q=>!q.pressing&&q.role!=='GK');
  const taken=new Set();
  for(const q of markers) q.markTarget=null;
  for(const att of attackers){
    let best=null,bd=1e9;
    for(const q of markers){
      if(taken.has(q)) continue;
      const d=dist(q.x,q.y,att.x,att.y);
      if(d<bd){bd=d;best=q;}
    }
    if(best&&bd<200){ best.markTarget=att; taken.add(best); }
  }
}

function thinkDefend(p,carrier,mates,opps){
  const s=G.sim;
  const tac=p.tac;
  const og=ownGoalX(p.team);

  // ── PRES GÖREVİ ──
  if(p.pressing){
    p.tx=carrier.x; p.ty=carrier.y; p.state='press';
    tryTackle(p,carrier);
    return;
  }

  // ── SAVUNMA HATTI (CB/FB) ──
  if(p.role==='CB'||p.role==='FB'){
    // Hat derinliği: taktik + top konumu
    const depth=lerp(CW*.30,CW*.14,tac.defDepth);   // kaleden uzaklık
    let lineX=p.team==='home'?6+depth:CW-6-depth;
    // Toptan daha ileride kalma (top yaklaşınca hat çöker)
    if(p.team==='home') lineX=Math.min(lineX,carrier.x-35);
    else lineX=Math.max(lineX,carrier.x+35);
    lineX=clamp(lineX,p.team==='home'?25:CW*.5,p.team==='home'?CW*.5:CW-25);
    // Markaj görevi varsa ve hat civarındaysa adamı tut (gol tarafı)
    if(p.markTarget&&Math.abs(p.markTarget.x-lineX)<90){
      p.tx=lerp(p.markTarget.x,og,.12);
      p.ty=lerp(p.markTarget.y,CH/2,.12);
    } else {
      p.tx=lineX;
      p.ty=clamp(lerp(p.hy,carrier.y,.45),25,CH-25);
    }
    p.state='line';
    if(dist(p.x,p.y,carrier.x,carrier.y)<30) tryTackle(p,carrier);
    return;
  }

  // ── DM: hattın önünü tara, pas hattını kes ──
  if(p.role==='DM'){
    if(p.markTarget){
      // Taşıyıcı ile markajım arasındaki pas hattını kapat
      p.tx=lerp(carrier.x,p.markTarget.x,.55);
      p.ty=lerp(carrier.y,p.markTarget.y,.55);
    } else {
      p.tx=clamp(lerp(og,carrier.x,.55),30,CW-30);
      p.ty=clamp(lerp(CH/2,carrier.y,.5),25,CH-25);
    }
    p.state='mark';
    if(dist(p.x,p.y,carrier.x,carrier.y)<28) tryTackle(p,carrier);
    return;
  }

  // ── AM/WG/ST: geri katlanma + markaj ──
  if(p.markTarget&&tac.pressInt>.3){
    p.tx=lerp(p.markTarget.x,og,.10);
    p.ty=lerp(p.markTarget.y,CH/2,.10);
    p.state='mark';
  } else {
    // Şekil koruma — taktik derinliğine göre katlan
    const fold=lerp(.2,.55,tac.defDepth);
    p.tx=clamp(lerp(p.hx,og,fold*.4),20,CW-20);
    p.ty=clamp(lerp(p.hy,carrier.y,.3),20,CH-20);
    p.state='shape';
  }
  if(dist(p.x,p.y,carrier.x,carrier.y)<28) tryTackle(p,carrier);
}

// ── TOP KAPMA MÜCADELESİ ─────────────────────────────────────────
function tryTackle(p,carrier){
  const s=G.sim;
  if(p.tackleCd>0||p.stunT>0) return;
  const d=dist(p.x,p.y,carrier.x,carrier.y);
  if(d>26) return;
  p.tackleCd=.5; // deneme sıklığı sınırı

  // savunma gücü vs taşıyıcının kontrolü
  const defP=p.defendPow*(p.tac.signature==='tackle'?p.tacBonus:1);
  const ctrl=carrier.control+(carrier.shieldT>0?carrier.eff.physical*.25:0);
  let prob=clamp(.16+(defP-ctrl)*.005+p.tac.pressInt*.10,.05,.62);
  if(Math.random()<prob){
    addLog(`${p.ref.name.split(' ')[0]} topu kaptı!`,'tackle');
    releaseBall();
    const b=s.ball;
    b.x=lerp(carrier.x,p.x,.5); b.y=lerp(carrier.y,p.y,.5);
    b.vx=p.dir*rand(20,50)+randn()*25; b.vy=randn()*35;
    b.phase='loose'; b.lastKicker=carrier; b.noPickupT=.3;
    carrier.stunT=.35;
    p.tackleCd=.8;
  } else {
    p.tackleCd=rand(.9,1.5);   // ıskaladı — kısa süre tekrar dalamaz
  }
}

// ═══════════════════════════════════════════════════════════════════
// KALECİ AI
// ═══════════════════════════════════════════════════════════════════
function thinkGK(p,opps){
  const s=G.sim;
  const b=s.ball;
  const og=ownGoalX(p.team);
  const lineX=og+p.dir*10;

  // Topu tutuyorsam → hemen dağıt (thinkCarrier'a girmeden burada)
  if(b.owner===p){
    const mates=teamOf(p).filter(m=>m!==p);
    let best=null,bu=-1e9;
    for(const m of mates){
      let lane=999;
      for(const o of opps) lane=Math.min(lane,ptLineDist(o.x,o.y,p.x,p.y,m.x,m.y));
      const u=clamp(lane,0,60)+(m.x-p.x)*p.dir*.15-dist(p.x,p.y,m.x,m.y)*.05;
      if(u>bu){bu=u;best=m;}
    }
    if(best&&p.decideCd<=0){
      const d=dist(p.x,p.y,best.x,best.y);
      const ang=Math.atan2(best.y-p.y,best.x-p.x)+randn()*(1.05-p.eff.passing/120)*.15;
      releaseBall();
      b.vx=Math.cos(ang)*clamp(200+d*.8,220,420); b.vy=Math.sin(ang)*clamp(200+d*.8,220,420);
      b.phase='pass'; b.receiver=best; b.friction=.945;
      best.state='receive';
      p.decideCd=.5;
    }
    return;
  }

  // Top bana yakın ve sahipsiz → çık ve topla
  if(!b.owner&&b.phase!=='shot'&&Math.abs(b.x-og)<CW*.16&&dist(p.x,p.y,b.x,b.y)<80){
    p.tx=b.x; p.ty=b.y; p.state='gk_claim'; return;
  }

  // Şut geliyor → kurtarış pozisyonu (doShot yönlendirdi, koru)
  if(b.phase==='shot'&&b.shot&&b.shot.team!==p.team){ return; }

  // Normal pozisyon: top ile kale arasında açıyı kapa
  const ty=clamp(lerp(CH/2,b.y,.4),GOAL_TOP+8,GOAL_BOT-8);
  const carrierNear=b.owner&&b.owner.team!==p.team&&Math.abs(b.owner.x-og)<CW*.28;
  p.tx=lineX+(carrierNear?p.dir*14:p.dir*4);
  p.ty=ty;
  p.state='gk';
}

// ═══════════════════════════════════════════════════════════════════
// HAREKET & FİZİK
// ═══════════════════════════════════════════════════════════════════
function updateAnchors(arr,team){
  const s=G.sim;
  const tac=tacticOf(team);
  const isHome=team==='home';
  const slots=FORMATIONS[G.formation];
  const attacking=s.ball.owner&&s.ball.owner.team===team;
  const ballShift=clamp((s.ball.x-CW/2)/(CW/2),-1,1)*40; // top tarafına kaydır

  for(const p of arr){
    let ax,ay;
    const sl=slots.find(s2=>(isHome?s2.id:'A'+s2.id)===p.slotId);
    if(sl){
      ax=isHome?sl.xp*CW*0.84+20:CW-(sl.xp*CW*0.84+20);
      ay=sl.yp*CH;
    } else { ax=CW/2; ay=CH/2; }
    const dir=p.dir;
    let advance=tac.lineH*100;
    if(attacking){
      advance+=({ST:40,WG:30,AM:26,DM:8,FB:6,CB:0,GK:0}[p.role]||0);
    } else {
      advance-=tac.defDepth*30;
      advance-=({CB:20,FB:16,DM:12}[p.role]||0);
    }
    if(p.role==='GK') advance=0;
    if(p.role!=='GK') ax+=ballShift*.5;
    if(p.role==='WG'&&tac.wingBias>.6){
      const wp=(tac.wingBias-.6)*80;
      ay=ay<CH/2?Math.max(22,ay-wp):Math.min(CH-22,ay+wp);
    }
    p.hx=clamp(ax+dir*advance,20,CW-20);
    p.hy=clamp(ay,20,CH-20);
  }
}

function moveAgent(p,dt){
  if(p.stunT>0){ p.vx*=.85; p.vy*=.85; p.x+=p.vx*dt; p.y+=p.vy*dt; return; }
  const dx=p.tx-p.x, dy=p.ty-p.y, d=Math.hypot(dx,dy);
  const stam=clamp(p.stamina/100,.4,1)*.5+.5;
  const sprintStates=new Set(['press','chase','run','receive','dribble','gk_dive','gk_claim']);
  let maxSpd=sprintStates.has(p.state)?p.pace:p.pace*.62;
  if(p.burstT>0) maxSpd=p.pace*1.3;
  if(G.sim.ball.owner===p) maxSpd*=.82;     // top sürerken yavaşlar
  if(G.sim.counter[p.team]>0&&p.tac.signature==='through') maxSpd*=1.06;
  maxSpd*=stam;

  if(d>2){
    p.vx=lerp(p.vx,(dx/d)*maxSpd,.30);
    p.vy=lerp(p.vy,(dy/d)*maxSpd,.30);
  } else { p.vx*=.75; p.vy*=.75; }
  const sp=Math.hypot(p.vx,p.vy);
  if(sp>maxSpd){p.vx=p.vx/sp*maxSpd;p.vy=p.vy/sp*maxSpd;}
  p.x=clamp(p.x+p.vx*dt,8,CW-8);
  p.y=clamp(p.y+p.vy*dt,8,CH-8);
  if(G.sim.ball.owner===p){
    // Top ayakta — hafif önde taşınır
    const b=G.sim.ball;
    b.x=p.x+p.dir*9; b.y=p.y; b.vx=0; b.vy=0;
  }
}

function separatePlayers(all){
  for(let i=0;i<all.length;i++){
    const a=all[i];
    for(let j=i+1;j<all.length;j++){
      const b=all[j];
      const dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy);
      const minD=a.team===b.team?32:24;
      if(d<minD&&d>0){
        const push=(minD-d)*.25;
        a.x+=(dx/d)*push;a.y+=(dy/d)*push;
        b.x-=(dx/d)*push;b.y-=(dy/d)*push;
      }
    }
  }
}

// ── TOP FİZİĞİ + YAKALAMA + GOL ───────────────────────────────────
function updateBall(dt){
  const s=G.sim;
  const b=s.ball;
  if(b.noPickupT>0) b.noPickupT-=dt;
  if(b.phase==='carried') return;

  b.x+=b.vx*dt; b.y+=b.vy*dt;
  const fri=Math.pow(b.friction,dt*60);
  b.vx*=fri; b.vy*=fri;
  const spd=Math.hypot(b.vx,b.vy);

  // ── GOL / KURTARIŞ KONTROLÜ ──
  if(b.phase==='shot'&&b.shot){
    const sh=b.shot;
    const goalLine=sh.team==='home'?CW-10:10;
    const crossed=sh.team==='home'?b.x>=goalLine:b.x<=goalLine;
    if(crossed){
      if(sh.outcome==='goal'&&b.y>GOAL_TOP-4&&b.y<GOAL_BOT+4){
        scoreGoal(sh.team,sh.shooter);
      } else if(sh.outcome==='save'&&sh.gk){
        addLog(`${sh.gk.ref.name.split(' ')[0]} KURTARDI! 🧤`,'shot');
        b.x=sh.gk.x; b.y=sh.gk.y; b.vx=0; b.vy=0;
        gainPossession(sh.gk);
      } else {
        // dışarı — sektir
        b.vx=-b.vx*.4; b.vy+=randn()*40; b.phase='loose'; b.shot=null; b.friction=.94;
      }
      return;
    }
    // Kurtarış: GK topa yeterince yaklaşırsa erken tutar
    if(sh.outcome==='save'&&sh.gk&&dist(sh.gk.x,sh.gk.y,b.x,b.y)<22){
      addLog(`${sh.gk.ref.name.split(' ')[0]} KURTARDI! 🧤`,'shot');
      gainPossession(sh.gk);
      return;
    }
  }

  // Duvarlar (volta — taç yok, sektirir)
  if(b.x<10){b.vx=Math.abs(b.vx)*.6;b.x=10;}
  if(b.x>CW-10){b.vx=-Math.abs(b.vx)*.6;b.x=CW-10;}
  if(b.y<10){b.vy=Math.abs(b.vy)*.6;b.y=10;}
  if(b.y>CH-10){b.vy=-Math.abs(b.vy)*.6;b.y=CH-10;}

  if(spd<8&&b.phase!=='carried'){ b.phase='loose'; b.shot=null; }

  // ── YAKALAMA (pas alma + araya girme doğal yolla) ──
  if(b.phase==='shot') return;    // şutu sadece GK kurtarır (yukarıda)
  const all=[...s.home,...s.away];
  for(const p of all){
    if(p.role==='GK'&&Math.abs(p.x-ownGoalX(p.team))>CW*.2) continue;
    if(b.noPickupT>0&&p===b.lastKicker) continue;
    if(p.stunT>0) continue;
    const isReceiver=b.receiver===p;
    const capR=isReceiver?24:14;
    if(dist(p.x,p.y,b.x,b.y)>capR) continue;
    // Hızlı top kontrol zorluğu: kontrol statı düşükse sekme şansı
    if(spd>140&&!isReceiver){
      const ctl=clamp(p.control/100,.3,.95);
      if(Math.random()>ctl){ // sekti
        b.vx+=randn()*60; b.vy+=randn()*60; b.noPickupT=.2; b.lastKicker=p;
        continue;
      }
    }
    // Araya girme logu
    if(b.phase==='pass'&&b.receiver&&p.team!==b.receiver.team)
      addLog(`${p.ref.name.split(' ')[0]} araya girdi!`,'tackle');
    gainPossession(p);
    return;
  }
}

function scoreGoal(team,shooter){
  const s=G.sim;
  s.score[team]++;
  updateScore();
  addLog(`⚽ GOL! ${shooter.ref.name} — ${s.score.home}–${s.score.away}`,'goal');
  showGoalAnim(shooter.ref.name);
  s.ball.vx=0; s.ball.vy=0; s.ball.phase='loose'; s.ball.shot=null; s.ball.owner=null; s.ball.receiver=null;
  s.freezeT=1.6;
  setTimeout(()=>{ if(G.sim.running) kickoff(team==='home'?'away':'home'); },100);
}

function staminaTick(dt){
  for(const p of [...G.sim.home,...G.sim.away]){
    const tac=p.tac;
    let drain=.14*tac.tempo+tac.pressInt*.08;
    const sp=Math.hypot(p.vx,p.vy);
    if(sp>p.pace*.75) drain+=.25;
    drain*=clamp(1.25-p.eff.physical/200,.6,1.2); // fizik yüksek → az yorulur
    p.stamina=Math.max(0,p.stamina-drain*dt*10);
  }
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
  ctx.strokeStyle='rgba(255,255,255,0.55)';
  ctx.strokeRect(6,CH*.26,56,CH*.48);
  ctx.strokeRect(6,CH*.355,24,CH*.29);
  ctx.strokeRect(CW-62,CH*.26,56,CH*.48);
  ctx.strokeRect(CW-30,CH*.355,24,CH*.29);
  ctx.strokeStyle='rgba(255,255,255,0.9)'; ctx.lineWidth=4;
  ctx.beginPath();ctx.moveTo(6,GOAL_TOP);ctx.lineTo(6,GOAL_BOT);ctx.stroke();
  ctx.beginPath();ctx.moveTo(CW-6,GOAL_TOP);ctx.lineTo(CW-6,GOAL_BOT);ctx.stroke();
  ctx.lineWidth=1.5;
}

function drawFrame(){
  drawField();
  drawBall();
  for(const p of G.sim.away) drawAgent(p);
  for(const p of G.sim.home) drawAgent(p);
}

function drawAgent(p){
  if(!p.ref) return;
  const x=p.rx, y=p.ry;
  const isHome=p.team==='home';
  const isCarrier=G.sim.ball.owner===p;
  const isGK=p.role==='GK';
  const stam=clamp(p.stamina/100,0,1);

  ctx.fillStyle='rgba(0,0,0,0.25)';
  ctx.beginPath();ctx.ellipse(x,y+14,10,4,0,0,Math.PI*2);ctx.fill();

  const stateColor={
    chase:'rgba(251,191,36,0.45)',
    press:'rgba(248,113,113,0.55)',
    run:'rgba(74,222,128,0.55)',
    receive:'rgba(96,165,250,0.45)',
    dribble:'rgba(232,121,249,0.55)',
    stun:'rgba(120,120,120,0.5)',
  }[p.state]||null;
  if(stateColor){
    ctx.strokeStyle=stateColor; ctx.lineWidth=2;
    ctx.beginPath();ctx.arc(x,y,21,0,Math.PI*2);ctx.stroke();
  }

  let fillColor=isHome?'#2563eb':'#dc2626';
  if(isGK) fillColor=isHome?'#f59e0b':'#7c3aed';
  ctx.fillStyle=fillColor;
  ctx.beginPath();ctx.arc(x,y,isGK?14:13,0,Math.PI*2);ctx.fill();

  const stAngle=-Math.PI/2;
  ctx.strokeStyle=stam>.5?'rgba(74,222,128,0.75)':stam>.25?'rgba(251,191,36,0.75)':'rgba(248,113,113,0.75)';
  ctx.lineWidth=2.5;
  ctx.beginPath();ctx.arc(x,y,isGK?16:15,stAngle,stAngle+stam*Math.PI*2);ctx.stroke();

  if(isCarrier){
    ctx.strokeStyle='rgba(255,255,255,0.95)';ctx.lineWidth=2.5;
    ctx.beginPath();ctx.arc(x,y,19,0,Math.PI*2);ctx.stroke();
  }

  ctx.fillStyle='#fff';
  ctx.font=`bold 9px 'Barlow Condensed',sans-serif`;
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.fillText(p.role,x,y);

  ctx.fillStyle='rgba(255,255,255,0.88)';
  ctx.font=`10px 'Barlow Condensed',sans-serif`;
  ctx.fillText(p.ref.name.split(' ')[0],x,y-24);

  ctx.lineWidth=1;
}

function drawBall(){
  const b=G.sim.ball; if(!b) return;
  const spd=Math.hypot(b.vx,b.vy);
  if(spd>25){
    const g=ctx.createRadialGradient(b.x,b.y,0,b.x,b.y,10+spd*.02);
    g.addColorStop(0,'rgba(255,255,255,0.35)');g.addColorStop(1,'transparent');
    ctx.fillStyle=g;ctx.beginPath();ctx.arc(b.x,b.y,10+spd*.02,0,Math.PI*2);ctx.fill();
    const trail=Math.min(spd/300,1);
    ctx.strokeStyle=`rgba(255,255,255,${trail*0.25})`;ctx.lineWidth=2;
    ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-b.vx*.05,b.y-b.vy*.05);ctx.stroke();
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
  if(s.ball&&s.ball.owner) s.possFrames[s.ball.owner.team]++;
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
