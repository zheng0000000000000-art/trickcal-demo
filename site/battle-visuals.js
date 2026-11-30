/*
 * 전투 프레임 표시 전용 캐릭터 뷰.
 * 게임 계산에는 영향 없음. 실제 트릭컬 에셋 대신 독립 SVG 캐릭터를 사용한다.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BattleVisuals = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const tint={광기:['#a981d9','#563d8c'],냉정:['#8dc4e3','#34618b'],순수:['#a7d882','#417b48'],활발:['#ffc27b','#b76b37'],우울:['#bba7da','#63508c'],공명:['#b4c3c2','#54716d']};
  function esc(s){return String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  function clamp(n,min,max){return Math.min(max,Math.max(min,Number(n)||0));}
  function sprite(u) {
    const [hair,shade]=u.monster?['#bd8b70','#714d40']:(tint[u.element]||tint['공명']);
    const torso=u.monster?'#d9aa83':u.role==='tank'?'#587786':u.role==='support'?'#f4c77b':'#d27893';
    const weapon=u.role==='tank'?'<rect x="7" y="44" width="14" height="25" rx="4" fill="#6e8290" stroke="#385160" stroke-width="2"/><rect x="10" y="48" width="8" height="10" fill="#d7e6e9"/>':u.role==='support'?'<path d="M76 67V30" stroke="#7b5f3e" stroke-width="4"/><path d="M70 28l7-11 7 11-7 7z" fill="#f7dc78"/>':'<path d="M75 67L82 30" stroke="#7d6c82" stroke-width="4"/><path d="M77 33l11-18 1 20z" fill="#d9ebf0"/>';
    const accessory=u.host?'<path d="M28 13l9-8 9 8 9-8 9 8-2 9H30z" fill="#f5cb56" stroke="#9c722b" stroke-width="2"/>':u.monster?'<path d="M26 22L15 8l19 12M65 22L79 8 61 20" fill="#c49b73" stroke="#714d40" stroke-width="2"/>':'';
    return `<svg class="actor-sprite" viewBox="0 0 96 94" aria-hidden="true" focusable="false">
      <ellipse cx="48" cy="88" rx="27" ry="5" fill="#234431" opacity=".18"/>
      <path d="M29 63L24 84M66 63l6 21" stroke="#584e54" stroke-width="9" stroke-linecap="round"/>
      <path d="M24 58Q48 43 72 58L68 78H29z" fill="${torso}" stroke="#5a4255" stroke-width="2"/>
      <path d="M28 59l-10 13M68 59l10 13" stroke="#f6d9c4" stroke-width="9" stroke-linecap="round"/>
      ${weapon}
      <path d="M24 29Q23 8 48 8Q72 8 73 29L78 57 64 56 30 56 18 57z" fill="${shade}"/>
      <ellipse cx="48" cy="41" rx="25" ry="25" fill="#ffe3d0" stroke="#8d6461" stroke-width="2"/>
      <path d="M21 36Q23 8 47 10Q71 8 74 36Q65 24 55 22Q44 37 21 36" fill="${hair}" stroke="${shade}" stroke-width="2"/>
      ${accessory}
      <ellipse cx="38" cy="45" rx="3.6" ry="5.5" fill="#40334d"/><ellipse cx="58" cy="45" rx="3.6" ry="5.5" fill="#40334d"/>
      <ellipse cx="30" cy="53" rx="6" ry="3" fill="#eea7af" opacity=".65"/><ellipse cx="67" cy="53" rx="6" ry="3" fill="#eea7af" opacity=".65"/>
      <path d="M45 57q3 4 7 0" fill="none" stroke="#a4686e" stroke-width="1.8" stroke-linecap="round"/>
    </svg>`;
  }
  function renderActor(u,state,view) {
    const hp=clamp(state.hp,0,u.maxHp||1), maxHp=Math.max(1,u.maxHp||1);
    const shield=clamp(state.shield,0,maxHp), sp=clamp(state.sp,0,100);
    const x=clamp(view.left,0,100), y=clamp(view.top,0,100), phase=clamp(view.phase,0,3600);
    const actionAge=clamp(view.actionAge,0,10);
    const action=['hit','heal','guard','cast','attack','boost','spgain','buff'].includes(view.action)?view.action:'idle';
    const down=hp<=0;
    const amount=clamp(view.amount,0,100000000);
    const side=view.side==='enemy'?'enemy':'ally';
    const title=esc(u.name);
    return `<span class="arena-unit actor ${side} ${u.host?'host':''} ${down?'down':''} action-${action}" style="--x:${x}%;--y:${y}%;--z:${Math.round(y)};--phase:-${phase}s;--action-delay:-${actionAge}s" title="${title}">
      <span class="actor-body">${sprite(u)}</span>
      ${amount>0 && ['hit','heal','guard','boost','spgain'].includes(action) ? '<span class="actor-pop '+action+'">'+(action==='spgain'?'SP +':action==='hit'||action==='boost'?'-':'+')+Math.ceil(amount)+'</span>' : ''}
      ${action==='buff' ? '<span class="actor-pop buff">강화</span>' : ''}
      <span class="actor-label">${title}</span>
      <span class="actor-bars"><span class="actor-hp"><i style="width:${hp/maxHp*100}%"></i><b style="width:${shield/maxHp*100}%"></b></span><span class="actor-sp"><i style="width:${sp}%"></i></span></span>
    </span>`;
  }
  return Object.freeze({renderActor});
});
