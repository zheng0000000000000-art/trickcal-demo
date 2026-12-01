/*
 * 사도 데이터 어댑터 (2단계).
 * 실제 편집 데이터는 data/apostles.json 하나만 유지한다.
 * 브라우저는 JSON에서 자동 생성한 data/apostles.browser.js를 먼저 로드한다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(require('./data/apostles.json'), require('./data/apostle-stats.json'), require('./data/skill-lv10.json'));
  else root.Units = factory(root.ApostleTable, root.ApostleStats, root.SkillLevel10);
})(typeof self !== 'undefined' ? self : this, function (table, statTable, skillTable) {
  'use strict';

  // 사도 데이터와 별개인 몬스터 역할 기본 키트.
  const ROLE_KITS = {
    tank: { low: { name:'보호막', effects:[{type:'shield',target:'self',pct:.3}] } },
    dealer: { low: { name:'필살기', effects:[{type:'dmg',target:'one',mult:2.6}] } },
    support: { low: { name:'치유', effects:[{type:'heal',target:'one',pct:.32}] } },
  };

  function fromTable(source, stats = statTable, skillCatalog = skillTable) {
    if (!source || source.schemaVersion !== 1 || !Array.isArray(source.characters))
      throw new Error('사도 데이터 테이블이 없거나 지원하지 않는 버전입니다.');
    if (source.characters.length !== 60)
      throw new Error('사도 데이터는 60명이어야 합니다.');
    const ids = new Set();
    const units = source.characters.map(record => {
      if (!record.id || ids.has(record.id)) throw new Error('중복 또는 누락된 사도 ID: '+record.id);
      ids.add(record.id);
      const { verification, ...data } = record;
      // 전투 엔진이 상태를 변경해도 원본 테이블은 오염되지 않게 복제한다.
      const unit = JSON.parse(JSON.stringify(data));
      const measured = stats && stats.characters && stats.characters[unit.id];
      unit.baseline = measured ? JSON.parse(JSON.stringify(measured)) : null;
      const level10 = skillCatalog && skillCatalog.characters && skillCatalog.characters[unit.id];
      unit.skillReference = level10 ? JSON.parse(JSON.stringify(level10)) : null;
      if (level10 && level10.combatOverrides) {
        for (const tier of ['low', 'high']) if (level10.combatOverrides[tier])
          unit[tier] = {...unit[tier], ...JSON.parse(JSON.stringify(level10.combatOverrides[tier]))};
      }
      return unit;
    });
    const aside = Object.fromEntries(units.map(u=>[u.id,u.aside]));
    const skills = Object.fromEntries(units.map(u=>[u.id,u.officialMax]));
    const grades = units[0].grades.map(({grade,lowUnlocked,highUnlocked,growthMultiplier})=>({
      grade,lowUnlocked,highUnlocked,growthMultiplier,
    }));
    const exceptions = {};
    for (const unit of units) {
      const changes = {};
      for (const entry of unit.grades) {
        const {grade,lowUnlocked,highUnlocked,growthMultiplier,...extra}=entry;
        if (Object.keys(extra).length) changes[grade]=extra;
      }
      if (Object.keys(changes).length) exceptions[unit.id]=changes;
    }
    return {UNITS:units,ROLE_KITS,ASIDES:aside,MAX_SKILLS:skills,
      GRADE_TABLE:grades,GRADE_EXCEPTIONS:exceptions};
  }

  return {...fromTable(table),fromTable};
});
