/*
 * 반복 시뮬레이션 (프로토타입 설계 6절)
 * 자동 플레이 두 가지(무작위 / 규칙 기반)로 여러 판을 돌려 제안서 9장 지표를 낸다.
 * 브라우저와 node 둘 다에서 쓴다:  node trickcal/prototype/sim.js 1000
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./game.js'));
  else root.Sim = factory(root.Game);
})(typeof self !== 'undefined' ? self : this, function (G) {
  'use strict';

  // 상점: 아티팩트 사기 + 장착 (11-27 카드 체계)
  const emptyMembers = run => run.party.filter(m => !m.art);
  function shopGreedy(run) {
    // 빈 장착 칸이 남아 있는 동안 살 수 있는 가장 비싼 아티팩트를 산다
    for (;;) {
      const need = emptyMembers(run).length - run.bag.length; if (need <= 0) break;
      const opts = run.shop.map((s, i) => ({ s, i })).filter(o => !o.s.sold && o.s.card.cost <= run.coins).sort((a, b) => b.s.card.cost - a.s.card.cost);
      if (!opts.length) break; G.buyArtifact(run, opts[0].i);
    }
    // 장착: 비싼 것부터 호스트 → 나머지 순서
    const order = run.party.slice().sort((a, b) => (b.host ? 1 : 0) - (a.host ? 1 : 0));
    for (const art of run.bag.slice().sort((a, b) => b.cost - a.cost)) { const m = order.find(x => !x.art); if (!m) break; G.equipArtifact(run, art.uid, m.uid); }
    G.leaveShop(run);
  }
  function shopRandom(run, r) {
    for (let k = 0; k < 4; k++) { const opts = run.shop.map((s, i) => i).filter(i => !run.shop[i].sold && run.shop[i].card.cost <= run.coins); if (!opts.length || r() < 0.4) break; G.buyArtifact(run, r.pick(opts)); }
    for (const art of run.bag.slice()) { if (r() < 0.8) G.equipArtifact(run, art.uid, r.pick(run.party).uid); }
    G.leaveShop(run);
  }
  const POLICIES = {
    random: {
      name: '무작위로 고르기',
      boss: (run, r) => r.int(run.bossChoices.length),
      node: (run, r) => r.int(run.nodeChoices.length),
      item: (run, r) => r.int(run.itemChoices.length),
      shop: shopRandom,
      swap: (run, r) => { const c = run.party.filter(m => !m.host); return r() < 0.5 ? null : r.pick(c).uid; },
      endless: () => true,
    },
    greedy: {
      name: '규칙으로 고르기',
      // 시너지가 맞는 보스 우선, 파티가 작으면 약한 보스 우선
      boss: (run) => {
        const counts = G.partyCounts(run);
        let best = 0, bestScore = -1e9;
        run.bossChoices.forEach((b, i) => {
          const el = G.unitById[b.id].element;
          const syn = (counts[el] || 0) * 2;
          const roleNeed = run.party.some(m => G.unitById[m.id].role === G.unitById[b.id].role) ? 0 : 1.5;
          const risk = (b.tier - 1) * (run.party.length <= 2 ? 1.6 : 0.6);
          const value = (b.tier - 1) * 1.0;
          const score = syn + roleNeed + value - risk;
          if (score > bestScore) { bestScore = score; best = i; }
        });
        return best;
      },
      // 빈 장착 칸이 있고 코인이 있으면 상점, 아니면 전투
      node: (run) => {
        const b = run.nodeChoices.indexOf('battle'), sh = run.nodeChoices.indexOf('shop');
        if (sh >= 0 && emptyMembers(run).length > run.bag.length && run.coins >= 12) return sh;
        return b >= 0 ? b : 0;
      },
      // 스펠: 월반 > 홀수 성격을 짝수로 > 스킬 피해 > 공격 속도 > 회복 > 체력
      item: (run) => {
        const counts = G.partyCounts(run);
        const score = sp => sp.fx.gradeAll ? 9 : sp.fx.gradeLow ? 7 : sp.fx.elementPlus ? ((counts[sp.fx.elementPlus] || 0) % 2 === 1 ? 6.5 : 1)
          : sp.id === 'master' ? 6 : sp.id === 'morale' ? 5 : sp.id === 'warm' ? 3 : sp.id === 'hp2' ? 2 : 1.5;
        let best = 0; run.itemChoices.forEach((sp, i) => { if (score(sp) > score(run.itemChoices[best])) best = i; });
        return best;
      },
      shop: shopGreedy,
      swap: (run) => {
        const grade = G.bossGrade(run.chosenBoss);
        const low = run.party.filter(m => !m.host).sort((a, b) => a.grade - b.grade)[0];
        return low && low.grade < grade ? low.uid : null;
      },
      endless: () => true,
    },
  };
  // 칸만 다르게 고르는 비교용: 규칙 방식 + 상점 칸 우선 / 항상 전투 칸
  POLICIES.safe = Object.assign({}, POLICIES.greedy, { name: '규칙 + 상점 칸 우선', node: (run) => Math.max(0, run.nodeChoices.indexOf('shop')) });
  POLICIES.brave = Object.assign({}, POLICIES.greedy, { name: '규칙 + 항상 전투 칸', node: (run) => Math.max(0, run.nodeChoices.indexOf('battle')) });
  // R0 목록을 따라가는 유저: 목록 사도가 후보에 있으면 그 사도, 없으면 규칙대로. 교체도 목록 사도 우선으로 남김
  POLICIES.follow = Object.assign({}, POLICIES.greedy, {
    name: '규칙 + 시너지 파티 목록 따라가기',
    boss: (run, r) => { const need = new Set(G.r0Needed(run)); const i = run.bossChoices.findIndex(b => need.has(b.id)); return i >= 0 ? i : POLICIES.greedy.boss(run, r); },
    swap: (run) => { const list = new Set(G.r0Parties(run).flatMap(p => p.core.concat(p.oneOf))); if (!list.has(run.chosenBoss.id)) return null; const out = run.party.find(m => !m.host && !list.has(m.id)); return out ? out.uid : null; },
  });

  function playOne(policyKey, seed, maxStage, runOpts) {
    const P = POLICIES[policyKey];
    const run = G.start(seed, runOpts || {});
    const r = (function (s) { let a = (s ^ 0x9e3779b9) >>> 0; const f = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; f.int = n => Math.floor(f() * n); f.pick = a2 => a2[Math.floor(f() * a2.length)]; return f; })(run.seed);
    let guard = 0;
    while (!run.over && guard++ < 500) {
      if (run.phase === 'boss-select') G.chooseBoss(run, P.boss(run, r));
      else if (run.phase === 'path') G.chooseNode(run, P.node(run, r));
      else if (run.phase === 'item') G.chooseItem(run, P.item(run, r));
      else if (run.phase === 'shop') P.shop(run, r);
      else if (run.phase === 'boss') G.fightBoss(run);
      else if (run.phase === 'recruit') G.recruit(run, run.party.length >= G.CONFIG.T1.partyMax ? P.swap(run, r) : null);
      else if (run.phase === 'clear') { if (maxStage > G.CONFIG.T1.baseStages && P.endless(run)) G.goEndless(run); else break; }
      if (run.stage > maxStage) break;
    }
    return run;
  }

  function runMany(policyKey, n, opts) {
    opts = opts || {};
    const maxStage = opts.maxStage || 12;
    const base = G.CONFIG.T1.baseStages;
    const stats = {
      policy: POLICIES[policyKey].name + (opts.randomHost ? ' · 무작위 호스트' : ''), runs: n,
      clearRate: 0, reachedAvg: 0, battlesAvg: 0,
      stageWin: {}, bossTierPick: { 1: 0, 2: 0, 3: 0 }, compositions: {}, elementMix: {},
      endlessReachAvg: 0, reachedDist: {},
      nodeBattle: 0, nodeTotal: 0, normalWin: 0, normalTotal: 0,
    };
    let endlessRuns = 0, endlessSum = 0;
    const stageTry = {}, stageWinCount = {};
    for (let i = 0; i < n; i++) {
      const seed = (opts.seedBase || 12345) + i * 7919;
      const run = playOne(policyKey, seed, maxStage, { randomHost: !!opts.randomHost });
      const reached = Math.min(G.reachedStage(run), maxStage);
      if (run.cleared) stats.clearRate++;
      if ([...run.achievements].some(a => a.startsWith('party-'))) stats.partyDone = (stats.partyDone || 0) + 1;
      stats.reachedAvg += reached; stats.battlesAvg += run.battles;
      stats.reachedDist[reached] = (stats.reachedDist[reached] || 0) + 1;
      let lastEldain = false;
      for (const e of run.log) {
        if (e.type === 'boss') stats.bossTierPick[e.tier]++;
        if (e.type === 'boss' && e.eldain) { stats.eldainPick = (stats.eldainPick || 0) + 1; }
        if (e.type === 'battle' && e.kind === 'boss' && lastEldain) { stats.eldainFight = (stats.eldainFight || 0) + 1; if (e.result === 'win') stats.eldainWin = (stats.eldainWin || 0) + 1; }
        if (e.type === 'boss') lastEldain = !!e.eldain;
        if (e.type === 'node') { stats.nodeTotal++; if (e.node === 'battle') stats.nodeBattle++; }
        if (e.type === 'battle' && e.kind === 'normal') { stats.normalTotal++; if (e.result === 'win') stats.normalWin++; if (e.stage === 1) { stats.s1Total = (stats.s1Total || 0) + 1; if (e.result === 'win') stats.s1Win = (stats.s1Win || 0) + 1; } }
        if (e.type === 'battle' && e.kind === 'boss') {
          stageTry[e.stage] = (stageTry[e.stage] || 0) + 1;
          if (e.result === 'win') stageWinCount[e.stage] = (stageWinCount[e.stage] || 0) + 1;
        }
      }
      // 기본 구간 끝 시점 파티 구성 (성격 구성)
      const atBase = partyAtStage(run, base);
      if (atBase) {
        const key = atBase.map(id => G.unitById[id].element).sort().join('');
        stats.compositions[key] = (stats.compositions[key] || 0) + 1;
        const exact = atBase.slice().sort().join(',');
        stats.elementMix[exact] = (stats.elementMix[exact] || 0) + 1;
      }
      if (run.endless) { endlessRuns++; endlessSum += reached; }
    }
    stats.clearRate = stats.clearRate / n;
    stats.reachedAvg = stats.reachedAvg / n;
    stats.battlesAvg = stats.battlesAvg / n;
    stats.endlessReachAvg = endlessRuns ? endlessSum / endlessRuns : 0;
    for (const s of Object.keys(stageTry)) stats.stageWin[s] = (stageWinCount[s] || 0) / stageTry[s];
    stats.uniqueParties = Object.keys(stats.elementMix).length;
    stats.topParty = Object.entries(stats.elementMix).sort((a, b) => b[1] - a[1])[0] || null;
    return stats;
  }

  function partyAtStage(run, stage) {
    // 기록으로 파티를 다시 만든다 (host + 해당 구간까지 영입·교체)
    const party = [run.hostId];
    let ok = false;
    for (const e of run.log) {
      if (e.stage > stage) break;
      if (e.type === 'recruit') party.push(e.id);
      if (e.type === 'swap') { const i = party.indexOf(e.out); if (i >= 0) party[i] = e.in; }
      if ((e.type === 'recruit' || e.type === 'swap' || e.type === 'recruit-skip') && e.stage === stage) ok = true;
    }
    return ok ? party : null;
  }

  function format(s) {
    const pct = x => (x * 100).toFixed(1) + '%';
    const lines = [];
    lines.push(`[${s.policy}] ${s.runs}판`);
    lines.push(`  시너지 파티(R0 목록) 완성 후 완주: ${pct((s.partyDone || 0) / s.runs)}`);
    lines.push(`  기본 구간 완주율: ${pct(s.clearRate)}  평균 도달 구간: ${s.reachedAvg.toFixed(2)}  평균 전투 수: ${s.battlesAvg.toFixed(1)}`);
    lines.push(`  구간별 보스전 승률: ${Object.entries(s.stageWin).map(([k, v]) => `${k}구간 ${pct(v)}`).join(' / ')}`);
    const tp = s.bossTierPick; const tt = tp[1] + tp[2] + tp[3] || 1;
    lines.push(`  갈림길에서 전투 선택: ${pct(s.nodeBattle / (s.nodeTotal || 1))}  일반 전투 승률: ${pct(s.normalWin / (s.normalTotal || 1))}  1구간 일반 전투 승률: ${pct((s.s1Win || 0) / (s.s1Total || 1))}`);
    lines.push(`  보스 선택(★): ★1 ${pct(tp[1] / tt)} / ★2 ${pct(tp[2] / tt)} / ★3 ${pct(tp[3] / tt)}`);
    if (s.eldainPick) lines.push(`  엘다인(특별 보스) 선택: ${s.eldainPick}번  승률: ${pct((s.eldainWin || 0) / (s.eldainFight || 1))}`);
    lines.push(`  기본 구간 완주 파티 종류: ${s.uniqueParties}가지  가장 많은 파티: ${s.topParty ? s.topParty[0] + ' (' + s.topParty[1] + '판)' : '-'}`);
    lines.push(`  무한 구간 평균 도달: ${s.endlessReachAvg.toFixed(2)}`);
    return lines.join('\n');
  }

  if (typeof module === 'object' && module.exports && require.main === module) {
    const n = parseInt(process.argv[2] || '500', 10);
    for (const k of Object.keys(POLICIES)) console.log(format(runMany(k, n)) + '\n');
    // 무작위 호스트 판 (첫 완주 뒤 열림, 기록은 따로)
    for (const k of ['random', 'greedy']) console.log(format(runMany(k, n, { randomHost: true })) + '\n');
  }

  return { POLICIES, runMany, playOne, format };
});
