  /* ==== 敵の予兆の音(GXR-008-5、DEC-112) ====
     予兆が始まった瞬間を見つけて、型ごとの音を敵の場所から鳴らす。判断は core/threat-cue.js。
     敵の AI(07-ai-combat.js ほか)は変えず、毎フレーム状態を読むだけ */
  const THREAT_SFX = { rush:'threatRush', swing:'threatSwing', heavy:'threatHeavy', drop:'threatDrop' };
  const threatLast = { on:-9, off:-9 };
  const _threatNdc = new THREE.Vector3();
  let threatNow = 0;
  function updateThreatCues(dt){
    threatNow += dt;
    for(const en of enemies){
      const kind = threatOf(en), was = en.threatKind || null;
      if(kind === was) continue;
      en.threatKind = kind;
      if(!kind || was || !en.group) continue;   // 予兆の途中で型が変わっても、鳴らし直さない
      const P = en.group.position;
      _threatNdc.set(P.x, P.y + 0.9, P.z).project(camera);
      const visible = onScreen(_threatNdc);
      const gain = threatGain({kind, visible, dist:Math.hypot(P.x - state.pos.x, P.z - state.pos.z), dy:P.y - state.pos.y,
        told:hasOwnTell(en), now:threatNow, last:threatLast});
      if(!gain) continue;
      threatLast[visible ? 'on' : 'off'] = threatNow;
      sfx(THREAT_SFX[kind], gain, P);
    }
  }
