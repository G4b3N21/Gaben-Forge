// simulator.js — Gaben ClashLab Monte Carlo Engine & Locked 2+1 Optimizer

function randNormal(mean, stdDev) {
  let u = 0, v = 0;
  while (u === 0) u = Math.random();
  while (v === 0) v = Math.random();
  const z = Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  return mean + z * stdDev;
}

// Dinamikus szinergia-szórás erőszint alapján (alacsonyabb szinten nagyobb a meglepetés esélye)
function getDynamicStdDev(power) {
  if (power < 450000) return 0.16;      // +/- 16% szórás (sok a nem maxolt hős/szinergia)
  if (power < 700000) return 0.125;     // +/- 12.5% szórás
  return 0.095;                         // +/- 9.5% szórás (maxos csapatoknál szűkebb rés)
}

// Ellenfél statisztikák előkészítése: ha van pontos Atk/Def, azt használja, ha nincs, becsüli
function resolveEnemyStats(enemyPlayer) {
  if (enemyPlayer.hasExact && enemyPlayer.atk > 0 && enemyPlayer.def > 0) {
    return {
      atk: enemyPlayer.atk,
      def: enemyPlayer.def,
      total: enemyPlayer.total,
      burst: enemyPlayer.burst || 0
    };
  }
  const ratio = Math.min(0.64, Math.max(0.40, randNormal(0.51, 0.055)));
  const atk = enemyPlayer.total * ratio;
  const def = enemyPlayer.total - atk;
  return { atk, def, total: enemyPlayer.total, burst: enemyPlayer.burst || 0 };
}

// Gyorsasági / Burst szorzó (0 = normál, 1 = gyors (+15%), 2 = 11mp pusztító (+30%))
function getBurstMultiplier(burstLevel) {
  if (burstLevel === 2) return 1.30;
  if (burstLevel === 1) return 1.15;
  return 1.00;
}

// Egyetlen párbaj szimulációja (Aszimmetrikus Atk vs Def + gyorsasági tie-breaker)
function simulateDuel(ownPlayer, enemyPlayer) {
  const ownBurst = getBurstMultiplier(ownPlayer.burst || 0);
  const enBurst = getBurstMultiplier(enemyPlayer.burst || 0);

  const ownAtkStd = getDynamicStdDev(ownPlayer.atk);
  const ownDefStd = getDynamicStdDev(ownPlayer.def);
  const enAtkStd = getDynamicStdDev(enemyPlayer.atk);
  const enDefStd = getDynamicStdDev(enemyPlayer.def);

  const ownAtkEff = ownPlayer.atk * ownBurst * randNormal(1.0, ownAtkStd);
  const ownDefEff = ownPlayer.def * randNormal(1.0, ownDefStd);
  const enAtkEff = enemyPlayer.atk * enBurst * randNormal(1.0, enAtkStd);
  const enDefEff = enemyPlayer.def * randNormal(1.0, enDefStd);

  const ownAttackWins = ownAtkEff > enDefEff;
  const enemyAttackWins = enAtkEff > ownDefEff;

  if (ownAttackWins && !enemyAttackWins) return true;  // 2:0 saját győzelem
  if (!ownAttackWins && enemyAttackWins) return false; // 0:2 ellenfél győzelem

  // 1:1 vagy 0:0 esetén: gyorsasági döntés (Burst szint + győzelmi fölény)
  const ownSpeedBonus = 1 + ((ownPlayer.burst || 0) * 0.14);
  const enSpeedBonus = 1 + ((enemyPlayer.burst || 0) * 0.14);

  const ownMargin = (ownAtkEff / Math.max(1, enDefEff)) * ownSpeedBonus;
  const enemyMargin = (enAtkEff / Math.max(1, ownDefEff)) * enSpeedBonus;
  const speedNoise = randNormal(1.0, 0.05);

  return (ownMargin * speedNoise) >= enemyMargin;
}

// Egy sáv lejátszása (növekvő összerő sorrend, max 2 győzelem/játékos)
function simulateLane(ownLaneMembers, enemyLaneMembers) {
  if (!ownLaneMembers.length) return false;
  if (!enemyLaneMembers.length) return true;

  const ownQueue = [...ownLaneMembers].sort((a, b) => a.total - b.total);
  const enemyQueue = [...enemyLaneMembers]
    .sort((a, b) => a.total - b.total)
    .map(e => resolveEnemyStats(e));

  let i = 0, j = 0;
  let ownWinsCount = 0;
  let enemyWinsCount = 0;

  while (i < ownQueue.length && j < enemyQueue.length) {
    const ownWon = simulateDuel(ownQueue[i], enemyQueue[j]);
    if (ownWon) {
      ownWinsCount++;
      enemyWinsCount = 0;
      j++;
      if (ownWinsCount >= 2) {
        i++;
        ownWinsCount = 0;
      }
    } else {
      enemyWinsCount++;
      ownWinsCount = 0;
      i++;
      if (enemyWinsCount >= 2) {
        j++;
        enemyWinsCount = 0;
      }
    }
  }

  return i < ownQueue.length;
}
// Teljes 3 sávos meccs szimulációja N alkalommal
function evaluateLineup(lineup, enemy, iterations = 1500, shuffleEnemy = false) {
  let matchWins = 0;
  let laneWins = { top: 0, mid: 0, bot: 0 };

  const allEnemyPlayers = [
    ...(enemy.top || []),
    ...(enemy.mid || []),
    ...(enemy.bot || [])
  ];

  for (let k = 0; k < iterations; k++) {
    let eTop = enemy.top || [];
    let eMid = enemy.mid || [];
    let eBot = enemy.bot || [];

    if (shuffleEnemy && allEnemyPlayers.length > 0) {
      const shuffled = [...allEnemyPlayers].sort(() => Math.random() - 0.5);
      const s1 = Math.min(10, Math.ceil(shuffled.length / 3));
      const s2 = Math.min(10, Math.ceil((shuffled.length - s1) / 2));
      eTop = shuffled.slice(0, s1);
      eMid = shuffled.slice(s1, s1 + s2);
      eBot = shuffled.slice(s1 + s2);
    }

    const wTop = simulateLane(lineup.top, eTop);
    const wMid = simulateLane(lineup.mid, eMid);
    const wBot = simulateLane(lineup.bot, eBot);

    if (wTop) laneWins.top++;
    if (wMid) laneWins.mid++;
    if (wBot) laneWins.bot++;

    const totalFlags = (wTop ? 1 : 0) + (wMid ? 1 : 0) + (wBot ? 1 : 0);
    if (totalFlags >= 2) matchWins++;
  }

  return {
    winRate: (matchWins / iterations) * 100,
    topRate: (laneWins.top / iterations) * 100,
    midRate: (laneWins.mid / iterations) * 100,
    botRate: (laneWins.bot / iterations) * 100
  };
}

// Mind a 6 sáv-permutáció tesztelése, hogy megtaláljuk a legrosszabb forgatókönyvet (Worst-Case)
function evaluateWorstCasePermutation(lineup, enemy, iterationsPerPerm = 350) {
  const perms = [
    ['top', 'mid', 'bot'],
    ['top', 'bot', 'mid'],
    ['mid', 'top', 'bot'],
    ['mid', 'bot', 'top'],
    ['bot', 'top', 'mid'],
    ['bot', 'mid', 'top']
  ];

  let worstRate = 100;
  let worstPermLabel = '';

  perms.forEach(p => {
    const permutedEnemy = {
      top: enemy[p[0]] || [],
      mid: enemy[p[1]] || [],
      bot: enemy[p[2]] || []
    };
    const res = evaluateLineup(lineup, permutedEnemy, iterationsPerPerm, false);
    if (res.winRate < worstRate) {
      worstRate = res.winRate;
      worstPermLabel = `${p[0].toUpperCase()[0]}-${p[1].toUpperCase()[0]}-${p[2].toUpperCase()[0]}`;
    }
  });

  return { worstRate, worstPermLabel };
}

// Lezárt (Locked) játékosokat is kezelő szimmetrikus 2+1 Optimalizáló
function findBest2Plus1Lineup(members, enemy, lockedMap = { top: [], mid: [], bot: [] }) {
  const lockedIds = new Set([
    ...(lockedMap.top || []),
    ...(lockedMap.mid || []),
    ...(lockedMap.bot || [])
  ]);

  const memberById = {};
  members.forEach(m => memberById[m.id] = m);

  const fixedTop = (lockedMap.top || []).map(id => memberById[id]).filter(Boolean);
  const fixedMid = (lockedMap.mid || []).map(id => memberById[id]).filter(Boolean);
  const fixedBot = (lockedMap.bot || []).map(id => memberById[id]).filter(Boolean);

  // Csak a szabadon mozgatható játékosokat osztjuk szét
  const freeMembers = members
    .filter(m => !lockedIds.has(m.id))
    .sort((a, b) => a.total - b.total);

  const laneCombos = [
    { attack: ['top', 'mid'], sac: 'bot' },
    { attack: ['top', 'bot'], sac: 'mid' },
    { attack: ['mid', 'bot'], sac: 'top' }
  ];

  const fixedByLane = { top: fixedTop, mid: fixedMid, bot: fixedBot };
  let bestResult = null;

  laneCombos.forEach(combo => {
    const [l1, l2] = combo.attack;
    const sacLane = combo.sac;

    // Mennyi szabad hely van a két erős sávban (max 10 fő/sáv)
    const cap1 = Math.max(0, 10 - fixedByLane[l1].length);
    const cap2 = Math.max(0, 10 - fixedByLane[l2].length);
    const totalStrongNeeded = Math.min(freeMembers.length, cap1 + cap2);

    const sacPool = freeMembers.slice(0, freeMembers.length - totalStrongNeeded);
    const strongPool = freeMembers.slice(freeMembers.length - totalStrongNeeded);

    // Párba állítjuk a legerősebb elérhető játékosokat
    const pairs = [];
    for (let i = 0; i < strongPool.length; i += 2) {
      pairs.push(strongPool.slice(i, i + 2));
    }

    const candidates = [];
    for (let t = 0; t < 120; t++) {
      const g1 = [...fixedByLane[l1]];
      const g2 = [...fixedByLane[l2]];
      const gSac = [...fixedByLane[sacLane], ...sacPool].slice(0, 10);

      pairs.forEach(pair => {
        if (pair.length === 2) {
          const firstToG1 = Math.random() < 0.5;
          const pA = firstToG1 ? pair[0] : pair[1];
          const pB = firstToG1 ? pair[1] : pair[0];
          if (g1.length < 10) g1.push(pA);
          else if (g2.length < 10) g2.push(pA);

          if (g2.length < 10) g2.push(pB);
          else if (g1.length < 10) g1.push(pB);
        } else if (pair.length === 1) {
          if (g1.length <= g2.length && g1.length < 10) g1.push(pair[0]);
          else if (g2.length < 10) g2.push(pair[0]);
        }
      });

      candidates.push({
        [l1]: g1,
        [l2]: g2,
        [sacLane]: gSac
      });
    }

    candidates.forEach(cand => {
      const knownRes = evaluateLineup(cand, enemy, 200, false);
      const shuffleRes = evaluateLineup(cand, enemy, 200, true);
      const combinedScore = (knownRes.winRate * 0.45) + (shuffleRes.winRate * 0.55);

      if (!bestResult || combinedScore > bestResult.combinedScore) {
        bestResult = {
          lineup: cand,
          combinedScore,
          sacLane
        };
      }
    });
  });

  if (bestResult) {
    bestResult.stats = evaluateLineup(bestResult.lineup, enemy, 2500, false);
    bestResult.shuffleStats = evaluateLineup(bestResult.lineup, enemy, 2000, true);
    bestResult.worstCase = evaluateWorstCasePermutation(bestResult.lineup, enemy, 350);
  }

  return bestResult;
}
