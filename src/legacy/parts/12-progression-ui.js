// 会話・ボス撃破演出・スフィア/スキル/ショップUI・撤退
// (12-progression-ui.js - concatenated with the other src/legacy/parts/*.js files
// into one shared scope at build time; see src/legacy/concat-plugin.js)

     BOSS DIALOGUE / CLEAR / DOWN EVENTS
  ========================================================= */
  // どのボスもdialogueLinesを個別に持つため、実際に使われるのは想定外の
  // 経路(未設定のボスが紛れ込んだ場合)のみの最終フォールバック。特定の
  // シナリオを前提にした固有名詞は書かない
  const BOSS_DIALOGUE_DEFAULT = [
    '……侵入者か。ここに、何用だ。',
    'この地に染みついた怪異は、そう容易くは去らぬ。',
    '立ち去るなら今のうちだ――さもなくば、相応の覚悟をしてもらうぞ!'
  ];

  const BOSS_AMBUSH_DIALOGUE_DEFAULT = [
    '……ぐっ!問答無用とは、卑怯なり!',
    'ならば良い――力を隠す理由も、もはやない!'
  ];

  // one closing line per personality, appended after the scenario-specific tavern lines
  const PERSONALITY_LINES = {
    brave:     '「面白い……行くしかないな」',
    calm:      '「……まずは見極めよう。急いては事を仕損じる」',
    cheerful:  '「これは胸が躍る!さあ、行こう!」',
    cautious:  '「油断は禁物だ。備えを整えてから向かおう」'
  };
  /* 第一章の本編(!legacyGrowth())の出撃会話の締めの一言(W0-6 / W1-5、DEC-016)。
     第一章では出撃ごとに主人公が決まっているので、性格の決まり文句ではなく、その出撃の
     主人公と場面に合う一言をシナリオごとに置く(時計塔と道はどちらも盗賊・同じ性格なので、
     性格では引けない)。テストモードの旧成長・第二章以降は PERSONALITY_LINES のまま */
  const CHAPTER1_SORTIE_CLOSING = {
    mansion:     '飯は、残しておいてくれ。二人分だ。',
    duskvillage: 'では、忘れないうちに行ってきます。',
    ghostship:   '行ってきます。灯が点く前に着きたいので。',
    clocktower:  '登るさ。降りるのは、そのとき考える。',
    road:        '戻しとくなよ。すぐ連れて帰る。',
  };

  // scenario-specific tavern gossip, shown once a scenario is picked, before the sortie begins
  // マスターと主人公が交互に話す「掛け合い」形式。renderDialogueLine()は
  // 文字列そのままなら直前の話者名を引き継ぐだけなので、掛け合いとして
  // 交互に切り替えるには、両者の台詞を両方とも{name, text}で明示する
  // 必要がある(どちらか一方だけ明示すると、地の文の話者名がプレイヤー側に
  // 引きずられたまま戻らなくなる)。関数形式なのは、話者名にstate.name
  // (キャラ作成後でないと決まらない)を使うため ―― この関数は
  // startScenarioTavernDialogue()から呼ばれる時点で初めて評価される
  const SCENARIO_TAVERN_DIALOGUE = {
    /* 最初のシナリオの導入。ここで怪異の正体を説明してしまわないこと。
       主人も断定はせず、噂と、確かめられる事実だけを渡す */
    mansion: ()=>{ const M='酒場の主人', Y=state.name||'あなた'; return [
      {name:M, text:'見ない顔だな。その剣は、飾りか。'},
      {name:Y, text:'いや。'},
      {name:M, text:'なら、頼みがある。鍛冶屋が一人、森の洋館へ工具を取りに行った。昼には戻ると言って、飯を頼んでいったんだ。二日前にな。'},
      {name:Y, text:'道に迷ったんじゃないのか。'},
      {name:M, text:'一本道だ。それに、半月前に荷を運んでいった男も、まだ戻らん。'},
      {name:M, text:'人影を見たと言う奴、声だと言う奴、酔ってたんだと笑う奴。話がひとつも揃わん。'}
    ]; },
    /* 第一章の本編では、弓師の口調(丁寧で落ち着いている)に合わせる(W0-6 / DEC-016)。
       噂を持ち込んだのは弓師自身(交代の会話)。旧成長・第二章以降は旧い文言のまま */
    ghostship: ()=>{ const M='酒場の主人', Y=state.name||'あなた';
      /* 第一章の船は沖に浮かんでいて、小舟で近づく(GHOSTSHIP-REBUILD-002)。旧成長・周回は旧い文言のまま */
      if(!legacyGrowth()) return [
        {name:M, text:'漁師は誰も寄りつかん。沈んだ船から引き上げた錨を、積んでいるそうでな。'},
        {name:Y, text:'錨なら、どの船にもあります。'},
        {name:M, text:'死人を繋いでおく錨だ、と言う奴もいる。'},
        {name:Y, text:'その人は、見たんですか。'},
        {name:M, text:'見た奴の話を聞いた、と言っていた。'},
        {name:Y, text:'では、まだ誰も見ていませんね。'},
        {name:M, text:'小舟は貸してやる。二人で乗って、二人で返しに来い。'}
      ];
      return [
        {name:M, text:'幽霊船か。正気の沙汰とも思えんが……'},
        {name:Y, text:'眉唾だとは思うが、話だけでも聞かせてくれ。'},
        {name:M, text:'霧の港に、朽ちた帆船が打ち上げられたそうだ。沈没船から引き上げた"錨"を積んでいたらしくてな。'},
        {name:Y, text:'ただの錨ひとつで、あそこまで朽ちるものか?'},
        {name:M, text:'ただの錨じゃない、という話でな。死者をこの世に縛りつける錨だとか。今も甲板を彷徨う亡霊がいるとか。'},
        {name:Y, text:'亡霊は、まだ船を降りていない……ということか。'},
        {name:M, text:'……さあな。海の男でさえ近寄らん場所さ。よほどの事情がなきゃ勧めんが……それでも行くかい?'}
      ]; },
    temple: ()=>{ const M='酒場の主人', Y=state.name||'あなた'; return [
      {name:M, text:'古代神殿か。あそこは魔物より、造りそのものが厄介でな。'},
      {name:Y, text:'どんな仕掛けがある?'},
      {name:M, text:'床は抜け、足場は動き、渡り損ねれば下まで真っ逆さまだそうだ。奥には魔物を閉じ込めた部屋もあるという。'},
      {name:Y, text:'守護神像がいる、とも聞いたが。'},
      {name:M, text:'ああ。大昔、神を自分たちで作ろうとした連中がいたそうでな。その成れの果てだという噂だ。'},
      {name:Y, text:'神になれなかった、ということか。'},
      {name:M, text:'さあな。ただ、神殿を守るという役目だけは律儀に続けているらしい。……それでも行くかい?'}
    ]; },
    // 第一章の本編では、盗賊のくだけた口調に合わせる(W0-6 / DEC-016)
    clocktower: ()=>{ const M='酒場の主人', Y=state.name||'あなた'; return !legacyGrowth() ? [
      /* 第一章の本編(対照表 GXR-006-clocktower-dialogue.md §2): 盗賊は、昔の景色を自分の目で見ている */
      {name:M, text:'先月から、毎晩七時十三分に塔が止まる。その間だけ、街に昔の景色が出る。'},
      {name:Y, text:'見た。角の菓子屋、とっくに潰れたのに灯りがついてた。'},
      {name:M, text:'入ったのか。'},
      {name:Y, text:'戸に手をかけたら、消えたよ。'},
      {name:M, text:'……管理人の娘さんが家を出たのが、七時十三分だそうだ。何年も前の話だがな。'},
      {name:Y, text:'で、親父は塔の上か。'},
      {name:M, text:'降りる階段は無い、って話もある。帰り道は、先に決めておけよ。'}
    ] : [
      {name:M, text:'時計塔か。……街の連中は、あの塔の鐘で起きて、あの鐘で眠る。'},
      {name:Y, text:'その鐘に、何かあったのか?'},
      {name:M, text:'それが先月から、毎晩七時十三分きっかりに止まるようになってな。様子を見に入った管理人が、まだ降りてこん。'},
      {name:Y, text:'管理人が、一人で?'},
      {name:M, text:'ああ。何年か前に、娘さんが家を出たきり戻らんのだと。塔にこもりきりで、様子がおかしいという者もいる。'},
      {name:Y, text:'娘の行方と、鐘に何か関係が?'},
      {name:M, text:'……さあな。ただ、七時十三分は――娘さんが家を出た時刻だ、という話でな。登るなら覚悟しな。降りる階段は、無いって話もある。'}
    ]; },
    conservatory: ()=>{ const M='酒場の主人', Y=state.name||'あなた'; return [
      {name:M, text:'硝子の温室か。……よく知っているな、そんな場所まで。'},
      {name:Y, text:'なぜ、そんなに詳しい?'},
      {name:M, text:'王命で建てられた研究施設でな。飢饉を根絶やしにする作物を作ろうとしていたのさ。'},
      {name:Y, text:'……それが、なぜ廃墟に?'},
      {name:M, text:'研究は成功したそうだ。だが、育てた植物の成長を、誰も止められなくなった。'},
      {name:Y, text:'研究員たちは……?'},
      {name:M, text:'誰一人、戻らなかった。今もあそこへ行くと、"助けて"だの"先生"だのと声が聞こえるという話でな。……それでも行くかい?'}
    ]; },
    /* 道(WORK 11 → 道 — その先へ、DEC-032)。酒場の隅にいた「影の旅人」が戻らない ――
       原案の「行方不明者の捜索」を起点にした導入。主人は理由を知らない */
    /* 第一章の本編(§4-5「酒場(翌朝)」): 朝の鐘の一行、盗賊が預かった懐中時計を
       返す、管理人は生還した(N-3)。隅の席の人物の名前は出さない(N-4) */
    road: ()=>{ const M='酒場の主人', Y=state.name||'あなた'; return !legacyGrowth() ? [
      {name:Y, text:'これ、塔の管理人に返しといてくれ。預かり物だ。'},
      /* 管理人は生還した(N-3)。CLOCKTOWER-001: 時間を動かし、鐘を鳴らしてから自分の足で降りてきた */
      {name:M, text:'自分で渡せばいい。今朝、自分の足で降りてきたぞ。鐘を鳴らしたのは自分だ、とだけ言ってな。'},
      {name:Y, text:'そういうのは苦手なんだよ。……おい、隅の奴は。'},
      {name:M, text:'鐘が鳴って、目を開けたら席が空いとった。街道を北へ歩いていくのを見た者がいる。'},
      {name:Y, text:'あいつ、金は持ってるのか。飯は。'},
      {name:M, text:'知らん。椅子は、引いたままにしてある。'}   // 最後の酒場(14-dungeon-road.js playChapter1Finale)で返ってくる
    ] : [
      {name:M, text:'……隅の席のあいつ、朝から戻っとらん。'},
      {name:Y, text:'いつもあそこに座ってた奴か。'},
      {name:M, text:'ああ。街道のほうへ歩いていくのを見た者がいる。……あいつが外へ出るのは、初めて見た。'},
      {name:Y, text:'探してくる。'},
      {name:M, text:'街道は一本だ。迷いはせん。……明るいうちに戻れよ。'}
    ]; },
    /* 宵待ちの村(DEC-001 の正式仕様「忘れられること」)。旧実装の
       「灯りを消して暮らす村」「桟橋伝いにしか進めない」は仕様ごと
       差し替わったので、主人の話す内容もそれに合わせてある */
    // 第一章の本編では、魔法使いの丁寧語に合わせる。問いの形で断定しない(W0-6 / DEC-016)
    duskvillage: ()=>{ const M='酒場の主人', Y=state.name||'あなた'; return !legacyGrowth() ? [
      // 本編(GXR-006-village-dialogue.md §2): 主人自身が思い出せないことで「忘れられた」を見せる
      {name:M, text:'宵待ちの村、か。その名前を、人の口から聞くのは久しぶりだ。'},
      {name:Y, text:'古い地図に、小さく載っていました。新しい地図には、湖だけです。'},
      {name:M, text:'昔は、うちにも魚を卸しに来ていたはずなんだ。帳面に、払いが残っている。'},
      {name:Y, text:'どんな人でしたか。'},
      {name:M, text:'それが、出てこん。毎週会っていたはずの顔だぞ。'},
      {name:M, text:'網も舟も、干したままだそうだ。人だけがいない。'},
      {name:Y, text:'その帳面、相手の名前は。'},
      {name:M, text:'書いてある。読めるのに、読んだそばから忘れる。気味が悪くてな、閉じた。'}
    ] : [
      {name:M, text:'……宵待ちの村、か。よくその名前が出てきたな。'},
      {name:Y, text: '何か知っているのか?'},
      {name:M, text:'湖のほとりの村でな。魚を獲って、舟を出して、それで暮らしていた。'},
      {name:Y, text:'いまは?'},
      {name:M, text:'誰もいない。いつからいないのかも、誰が住んでいたのかも、もう誰も言えん。'},
      {name:Y, text: '……忘れられた、ということか。'},
      {name:M, text:'ああ。ただな、物は残っているらしい。網も、舟も、干したままだと。'},
      {name:Y, text: '人だけがいない、と。'},
      {name:M, text:'そういうことだ。……忘れられたままそこに居るものがいる、という話もある。それでも行くかい?'}
    ]; },
    waterway: [] // unused placeholder - waterway builds its own lines per personality/gender, see WATERWAY_VACATION_LINES below
  };

  // Once you have cleared a place, the keeper has nothing left to gossip about
  // - he switches to sending you off, and the difficulty star does the talking.
  const SCENARIO_TAVERN_REPEAT = {
    mansion: [
      'また洋館かい。物好きなもんだ。',
      '灯はまだ消えちゃいないらしい。あの館は、倒しても倒しても元に戻るという話でな。',
      '……気をつけな。行くたびに、手強くなってるって話も聞くよ。'
    ],
    ghostship: [
      'またあの船へ行くのかい。',
      '霧が晴れると、いつの間にか同じ場所に戻ってきてる――そういう船さ。',
      '前より濃い霧が出てるらしい。用心しな。'
    ],
    temple: [
      'また神殿かい。あの仕掛けを、もう覚えちまったってわけだ。',
      'だが妙な話でな。行くたびに石兵の数が増えてる、という奴がいる。',
      '……足元だけは、慣れた頃が一番危ないよ。'
    ],
    clocktower: [
      'また塔かい。物好きにも程がある。',
      '……妙なんだ。お前さんが降りてくるたび、鐘は正しく鳴る。',
      'それが三日もすれば、また狂う。何度でも、な。'
    ],
    conservatory: ()=>{ const M='酒場の主人', Y=state.name||'あなた'; return [
      {name:M, text:'また温室かい。あの茨の周期を、もう覚えちまったのか。'},
      {name:Y, text:'あの声の主が誰なのか、まだわからない。'},
      {name:M, text:'……無理に確かめなくてもいい。あそこの主は、声を使って人を誘い込むという噂もあるからな。'},
      {name:M, text:'一つだけ言っておく。切られるたびに根は深くなるそうだ。……行くたびに、迎えが手強くなってるって意味さ。'}
    ]; },
    duskvillage: [
      'また宵待ちの村かい。物好きなもんだ。',
      'あそこは何も変わらんだろう。人が戻るわけでもない。',
      '……ただ、あんたが行ったことだけは、こっちが覚えてるよ。'
    ],
    waterway: []
  };

  // the waterway scenario is entirely the player's own monologue (no tavern
  // keeper involved), so every line is written per personality x gender
  // rather than reusing the generic tavern-gossip + closing-line pattern
  const WATERWAY_VACATION_LINES = {
    brave:    { male:['そろそろ骨休めといくか。海でも見てくるとしよう。','……よし、行くか。'],
                female:['たまには骨休めもいいわね。海でも見に行こうかしら。','……よし、決めた。'] },
    calm:     { male:['そろそろ休息を取るべきだろう。海を眺めるのも悪くない。','……行くとしよう。'],
                female:['少し休息が必要ね。海でも眺めに行こうかしら。','……そうしましょう。'] },
    cheerful: { male:['よーし、たまには休みだ!海でも見に行くか!','楽しみだな!'],
                female:['わーい、久しぶりのお休み!海でも見に行こっと!','楽しみ!'] },
    cautious: { male:['……たまには休むのも大事か。海でも見に行ってみるか。','……まあ、行ってみよう。'],
                female:['……休息も必要よね。海を見に行ってみようかしら。','……そうね、行ってみましょう。'] }
  };
  const WATERWAY_COLD_LINES = {
    brave:    { male:['……少し冷えてきたな。','トイレにでも行くか。'],
                female:['……少し冷えてきたわね。','お手洗いにでも行こうかしら。'] },
    calm:     { male:['……体が冷えてきたな。','トイレへ行くとしよう。'],
                female:['……少し冷えてきたわ。','お手洗いに行きましょう。'] },
    cheerful: { male:['うわ、なんか急に寒くなってきたな!','トイレ行ってこよ!'],
                female:['あれ、なんか寒くなってきたかも!','お手洗い行ってこよっと!'] },
    cautious: { male:['……冷えてきたな。あまり長居はよくないか。','トイレに寄っておくか。'],
                female:['……少し冷えてきたわね。長居はよくないかしら。','お手洗いに寄っておきましょう。'] }
  };
  const WATERWAY_SLEEP_LINES = {
    brave:    { male:['個室に入り、用を足す。','「はぁ……やっと落ち着いた」','出ようとした瞬間、急に強い眠気が襲う。','「なんだ、これは……」','……'],
                female:['個室に入り、用を足す。','「はぁ……やっと落ち着いた」','出ようとした瞬間、急に強い眠気が襲う。','「な、何これ……」','……'] },
    calm:     { male:['個室に入り、用を足す。','「……落ち着いたな」','出ようとした瞬間、急な眠気に襲われる。','「妙だな、これは……」','……'],
                female:['個室に入り、用を足す。','「……少し落ち着いたわ」','出ようとした瞬間、急な眠気に襲われる。','「おかしいわね、これは……」','……'] },
    cheerful: { male:['個室に入り、用を足す。','「ふぅ、すっきりした!」','出ようとした瞬間、急に眠気が……','「え、なんで急に眠く……」','……'],
                female:['個室に入り、用を足す。','「ふぅ、すっきり!」','出ようとした瞬間、急に眠気が……','「えっ、なんで急に眠く……」','……'] },
    cautious: { male:['個室に入り、用を足す。','「……よし」','出ようとした瞬間、強い眠気に襲われる。','「まさか、何かされたのか……?」','……'],
                female:['個室に入り、用を足す。','「……よし」','出ようとした瞬間、強い眠気に襲われる。','「まさか、何かされたの……?」','……'] }
  };
  const WATERWAY_VACATION_REPEAT = {
    brave:    ['また海か。……いや、狙いは埠頭の下だ。','あの妙な眠気ごと、正面から受けて立つ。'],
    calm:     ['海を見に行く、ということにしておこう。','……本当の目的は、埠頭の下だがな。'],
    cheerful: ['海だー!……というのは建前で。','あの水路、もう一回もぐってやる!'],
    cautious: ['……また、あの眠気に呑まれに行くのか。','分かっていて行くぶん、今度は備えがある。']
  };
  const WATERWAY_COLD_REPEAT = {
    brave:    ['……来たな。この冷え方だ。','今度は自分から行ってやる。'],
    calm:     ['……この冷え込み、覚えがある。','ならば、こちらから向かうとしよう。'],
    cheerful: ['お、来た来た!この寒さ!','よーし、行ってやる!'],
    cautious: ['……冷えてきた。やはり、前と同じだ。','覚悟の上だ。行こう。']
  };
  const WATERWAY_SLEEP_REPEAT = {
    brave:    ['個室に入り、扉を閉める。','案の定、瞼が重くなってくる。','「……来い」','……'],
    calm:     ['個室に入り、扉を閉める。','予期したとおり、意識が沈んでいく。','「……やはりな」','……'],
    cheerful: ['個室に入り、扉を閉める。','来た来た、この眠気!','「いってきまーす!」','……'],
    cautious: ['個室に入り、扉を閉める。','分かっていても、抗えない眠気が来る。','「……ここからが本番だ」','……'] }
  ;
  function getWaterwayRepeatLines(table){
    return (table[selectedPersonality] || table.brave).slice();
  }

  function getWaterwayLines(table){
    const p = table[selectedPersonality] || table.brave;
    return (p[state.gender] || p.male).slice();
  }

  /* =========================================================
     5人目「影の旅人」―― 酒場の片隅にいる謎めいたNPC(まだ仲間ではない)

     このキャラは「ある日いきなり仲間になる」のではなく、最初から
     ずっと酒場にいた人物が、後にプレイアブル化する……という体験に
     したいという設計意図があるため、まずこの段階では戦闘に一切
     関わらない「話しかけると短い会話が返ってくるだけのNPC」として
     実装してある。プレイアブル化(名もなき街道クリア後)は別途、
     行方不明者の捜索イベントを起点に追って実装する。
     state.shadowGuideMet: 初回の会話(酒場の案内)を済ませたか
     state.shadowGuideTalks: 以後の会話回数(反応のバリエーション用)
  ========================================================= */
  /* 話者名。「影の旅人」の名前は道での正式加入まで出さない(DEC-004 N-4)――
     第一章の本編では「？？？」。テストモードは従来の表示のまま */
  const SHADOW_GUIDE_NAME = '影の旅人';
  function shadowGuideSpeaker(){ return legacyGrowth() ? SHADOW_GUIDE_NAME : '？？？'; }

  // 初対面: インフォグラフィック本文の「最初の会話」をほぼそのまま採用。
  // 後半は完全なチュートリアルNPCとして、酒場の主要施設(店主/鍛冶士)を
  // 一言で案内する ―― プレイヤーが「ああ、この子は案内役か」と自然に
  // 誤解する下地を作るための会話
  const SHADOW_GUIDE_FIRST_MEET = ()=>{ const S=shadowGuideSpeaker(), Y=state.name||'あなた'; return [
    ...(legacyGrowth() ? [
      {name:S, text:'……こんにちは。'},
      {name:Y, text:'……こんにちは。'},
      {name:S, text:'ここは、初めてですか?'},
      {name:Y, text:'そうだ。'},
      {name:S, text:'そうでしょうね。'},
      {name:Y, text:'分かるのか?'},
      {name:S, text:'見れば。'},
      {name:S, text:'あちらが、この酒場の主人です。依頼や出撃の相談は、あの人に。'},
    ] : [
      {name:S, text:'こんにちは。'},
      {name:Y, text:'ああ。'},
      {name:S, text:'入る時に、足元を見ました。初めての人は、みんなそうします。段があるので。'},
      {name:S, text:'依頼は、カウンターのあの人に。私は、座っているだけです。'},
    ]),
    /* 鍛冶士は洋館から連れ帰るまで酒場に居ない(state.smithJoined)。
       ここで「奥にいるのが鍛冶士」と言ってしまうと、居ない人物を指す
       ことになるので、加入の前後で指す先を変える ―― 加入前は同じ場所に
       置いてある仮設の作業台のほう */
    /* 本編の加入前は作業台も無い(PROGRESSION-004)ので、作業台を指す行は出さない */
    /* 第一章(本編)の鍛冶屋は装備の管理だけで、鑑定・強化は無い(HD-2)。本編では
       無い機能を案内しない(CH1-T1、Human 承認の文言)。テストモードは従来の文のまま */
    (state.smithJoined
      ? {name:S, text: legacyGrowth()
          ? '奥にいるのが鍛冶士。装備の鑑定や強化は、そちらで頼めます。'
          : '奥にいるのが鍛冶士。装備のことは、そちらで。'}
      : smithFacilityAvailable(state)
        ? {name:S, text:'奥の隅に、間に合わせの作業台があります。鑑定や研ぎは、あそこで自分で。'}
        : null),
    legacyGrowth() ? {name:S, text:'依頼を受けて、外の廃墟や遺跡へ向かう……それが、この街での仕事のようです。'} : null,
    legacyGrowth() ? {name:S, text:'……私も、詳しいわけではありませんが。見ていれば、分かることもあります。'} : null
  ].filter(Boolean); };

  // 二回目以降: インフォグラフィックの「酒場での役割」「他のNPCとの
  // 関係」から、テンポの良い掛け合いを数種類抜粋。会話のたびに
  // shadowGuideTalksを進めて順番に出す(会話回数で分岐する以外のロジックは
  // まだ持たせていない ―― 行方不明者の捜索イベントを実装する際に、
  // ここへ「一人が帰ってこない」の分岐を追加する想定)
  const SHADOW_GUIDE_REPEAT = [
    ()=>{ const S=shadowGuideSpeaker(), Y=state.name||'あなた'; return [
      {name:S, text:'……近く、新しい人が来ます。'},
      {name:Y, text:'誰だ?'},
      {name:S, text:'分かりません。'},
      {name:Y, text:'分からないのに、よく分かるな。'},
      {name:S, text:'……そうですね。'}
    ]; },
    ()=>{ const S=shadowGuideSpeaker(), Y=state.name||'あなた'; return [
      {name:S, text:'マスターが、何か考え込んでいるようです。'},
      {name:Y, text:'よくあることなのか?'},
      {name:S, text:'……分かりません。でも、聞いてあげてください。'}
    ]; },
    ()=>{ const S=shadowGuideSpeaker(), Y=state.name||'あなた'; return [
      {name:Y, text:'……お前は、いつからここにいる?'},
      {name:S, text:'……。'},
      {name:S, text:'分かりません。'},
      {name:Y, text:'覚えていないのか?'},
      {name:S, text:'ずっと、ここにいた気がします。それだけです。'}
    ]; },
    ()=>{ const S=shadowGuideSpeaker(), Y=state.name||'あなた'; return [
      {name:S, text:'……ここは、落ち着きます。'},
      {name:Y, text:'意外だな。'},
      {name:S, text:'そうですか?'},
      {name:Y, text:'いや……何でもない。'}
    ]; },
  ];

  // 第一章の本編(GXR-006-road-dialogue.md §10)
  const SHADOW_GUIDE_REPEAT_CH1 = [
    ()=>{ const S=shadowGuideSpeaker(), Y=state.name||'あなた'; return [
      {name:S, text:'椅子が、ひとつ増えました。'}, {name:Y, text:'誰か来るのか。'}, {name:S, text:'椅子が増えたので。'} ]; },
    ()=>{ const S=shadowGuideSpeaker(), Y=state.name||'あなた'; return [
      {name:S, text:'主人が、同じ杯をさっきから拭いています。'}, {name:Y, text:'聞いてみる。'} ]; },
    ()=>{ const S=shadowGuideSpeaker(), Y=state.name||'あなた'; return [
      {name:Y, text:'いつからここにいる。'}, {name:S, text:'この傷が、もう少し浅かった頃から。'}, {name:S, text:'（卓の傷を、指でなぞった）'} ]; },
    ()=>{ const S=shadowGuideSpeaker(), Y=state.name||'あなた'; return [
      {name:S, text:'うるさい日のほうが、落ち着きます。'}, {name:Y, text:'変わってるな。'}, {name:S, text:'静かだと、遅れて聞こえるので。'} ]; },
  ];

  function talkToShadowGuide(){
    if(state.dialogueActive) return;
    state.dialogueActive = true;
    state.dialogueBoss = null;
    state.dialogueKind = 'shadowGuide';
    state.dialogueIndex = 0;
    if(!state.shadowGuideMet){
      state.dialogueLines = SHADOW_GUIDE_FIRST_MEET();
      state.shadowGuideMet = true;
    } else {
      const list = legacyGrowth() ? SHADOW_GUIDE_REPEAT : SHADOW_GUIDE_REPEAT_CH1;
      const variant = list[state.shadowGuideTalks % list.length];
      state.dialogueLines = variant();
      state.shadowGuideTalks++;
    }
    renderDialogueLine(state.dialogueLines[0]);
    document.getElementById('dialogue-overlay').classList.add('active');
  }

  function startScenarioTavernDialogue(scenarioKey){
    // 一覧側でボタンごと出さないようにしてあるが、ここでも二重に防ぐ
    // (renderScenarioList()参照)
    /* 本編で出せるのは一覧と同じ ―― いま進めているシナリオひとつだけ
       (WORK 11)。レベルでは止めない(WORK 10 で一覧側はレベル判定を
       外したのに、ここに旧いレベル判定が残っていて、推奨レベルに
       届いていないと宵待ちの村へ出られなかった) */
    const def = SCENARIO_DEFS.find(s=>s.key===scenarioKey);
    if(!def || !def.unlocked || !mainlineAvailable(scenarioKey, state.scenarioClears)) return;
    state.dialogueActive = true;
    state.dialogueBoss = null;
    state.dialogueKind = 'town';
    state.pendingScenario = scenarioKey;
    state.dialogueIndex = 0;
    if(scenarioKey==='waterway'){
      state.dialogueLines = isRepeatRun('waterway')
        ? getWaterwayRepeatLines(WATERWAY_VACATION_REPEAT)
        : getWaterwayLines(WATERWAY_VACATION_LINES);
      document.getElementById('dialogue-name').textContent = state.name || '';
    } else {
      // 各エントリは配列、または(state.nameを使うため)遅延評価する関数の
      // どちらもあり得るので、.length等で扱う前にここで一度だけ解決する
      const repeatRaw = isRepeatRun(scenarioKey) ? SCENARIO_TAVERN_REPEAT[scenarioKey] : null;
      const repeat = typeof repeatRaw === 'function' ? repeatRaw() : repeatRaw;
      const baseRaw = (repeat && repeat.length) ? repeat
                    : (SCENARIO_TAVERN_DIALOGUE[scenarioKey] || SCENARIO_TAVERN_DIALOGUE.mansion);
      const base = typeof baseRaw === 'function' ? baseRaw() : baseRaw;
      // 第一章の本編はシナリオごとの一言(DEC-016)。旧成長・第二章以降は性格の決まり文句
      const closing = (!legacyGrowth() && CHAPTER1_SORTIE_CLOSING[scenarioKey]) || PERSONALITY_LINES[selectedPersonality] || '';
      // 締めの一言は主人公自身の呟きなので、話者名も主人公に切り替える
      // (以前は最後まで「酒場の主人」名義のまま表示されていた)
      state.dialogueLines = closing ? base.concat([{name: state.name || 'あなた', text: closing}]) : base.slice();
      document.getElementById('dialogue-name').textContent = '酒場の主人';
    }
    renderDialogueLine(state.dialogueLines[0]);
    document.getElementById('dialogue-overlay').classList.add('active');
  }

  function startBossDialogue(boss){
    sfx('bossWake');
    state.dialogueActive = true;
    state.dialogueBoss = boss;
    // A first-meeting speech read out for the fifth time is the single most
    // jarring thing about farming a scenario, so bosses get a shorter line
    // for anyone who has already put them down once.
    state.dialogueLines = boss.sneakAttacked
      ? (boss.ambushDialogueLines || BOSS_AMBUSH_DIALOGUE_DEFAULT)
      : ((isRepeatRun() && boss.repeatDialogueLines) || boss.dialogueLines || BOSS_DIALOGUE_DEFAULT);
    state.dialogueIndex = 0;
    document.getElementById('dialogue-name').textContent = boss.dialogueName || '???';
    document.getElementById('dialogue-text').textContent = state.dialogueLines[0];
    document.getElementById('dialogue-overlay').classList.add('active');
    // don't seal the door on a sneak-attack trigger: the player may not have
    // actually walked through it yet, and locking it here could trap them
    // outside, unable to reach the boss at all
    if(!boss.sneakAttacked && boss.bossDoorKey){
      lockDoorForFight(getDoor(boss.bossDoorKey)); // seal the room - no leaving mid-fight
    }
  }

  // dialogueLinesの1エントリは、これまで通りの文字列(dialogue-nameを
  // 変えずに表示)に加えて、{name, text}(その行だけ話者を切り替える)も
  // 許容する。酒場のマスターと主人公が交互に話す「掛け合い」の会話を、
  // 既存の一方向テキスト送り演出にそのまま乗せるための最小拡張
  function renderDialogueLine(line){
    // 台詞ごとの表情(任意: {name, text, expr})。書いた台詞だけ剣士の顔に当たる(CHARACTER-REBUILD-009。22-warrior-face.js)
    state.dialogueExpr = (line && typeof line === 'object' && line.expr) || null;
    if(typeof line === 'string'){
      document.getElementById('dialogue-text').textContent = line;
    } else {
      document.getElementById('dialogue-name').textContent = line.name;
      document.getElementById('dialogue-text').textContent = line.text;
    }
  }

  function advanceDialogue(){
    // 演出中の台詞は、送られたら演出の次の手順へ(WORK 12.1)
    if(cutsceneWaitingForInput()){ releaseCutsceneLine(); return; }
    if(!state.dialogueActive || !state.dialogueLines) return;
    /* 勝利の顔の寄り(1.2 秒、22-warrior-face.js)の間は、会話の窓が無いので送らない ―― 送ると終わった会話の
       終わりの処理が走り、寄りの間に入力が戻っていた(レビュー 009 の指摘) */
    if(victoryFaceActive()) return;
    state.dialogueIndex++;
    if(state.dialogueIndex >= state.dialogueLines.length){
      document.getElementById('dialogue-overlay').classList.remove('active');
      state.dialogueActive = false;
      if(state.dialogueBoss){ state.dialogueBoss.triggered = true; }
      state.dialogueBoss = null;
      if(state.dialogueKind==='town'){
        state.dialogueKind = null;
        const key = state.pendingScenario;
        state.pendingScenario = null;
        if(key) launchScenario(key);
      } else if(state.dialogueKind==='waterwaySleep'){
        state.dialogueKind = null;
        fadeTransition(()=>{
        state.pos.copy(WATERWAY_UNDERGROUND_ENTRY);
        state.vel.set(0,0,0);
        repositionAlliesToPlayer();
        camera.position.copy(state.pos).add(getCamOffset());
        spawnLog('……気づくと、見知らぬ場所にいた');
        });
      } else if(state.dialogueKind==='waterwayFall'){
        state.dialogueKind = null;
        fadeTransition(()=>{
          state.pos.set(-99,0,-67);
          state.vel.set(0,0,0);
          repositionAlliesToPlayer();
          camera.position.copy(state.pos).add(getCamOffset());
          spawnLog('🪨 瓦礫の底に落ちた……');
        });
      } else if(state.dialogueKind==='towerCollapse'){
        state.dialogueKind = null;
        state.dialogueActive = false;
        clearMovementInput(false);
        setTowerClock(7, 14);   // 時間が動き出した(文字盤の針。CLOCKTOWER-001)
        towerTimeResumes();     // 塔の振り子・歯車の輪・街の灯りが動き出す(CLOCKTOWER-002)
        spawnToast('🪜 見晴台への階段が開いた。急げ');
      } else if(state.dialogueKind==='towerEscape'){
        state.dialogueKind = null;
        // isDefeat=false: the leap is the victory lap, not a retreat
        returnToTown(false);
      } else if(state.dialogueKind==='bossEnding'){
        state.dialogueKind = null;
        returnToTown(false);
      } else if(state.dialogueKind==='jobPromotion'){
        state.dialogueKind = null;
        applyPendingJobPromotion();
      } else if(state.dialogueKind==='shadowGuide'){
        state.dialogueKind = null;
      } else if(state.dialogueKind==='ghostHomecoming'){
        state.dialogueKind = null;   // 閉じたら通常の酒場の操作へ
      } else if(state.dialogueKind==='chapter1Return'){
        // 帰還の会話(CH1-EXP X-5)。閉じたら次の主人公が歩み寄る(14-hud-boot.js)
        state.dialogueKind = null;
        onChapter1ReturnTalkClosed();
      } else if(state.dialogueKind==='chapter1Join'){
        /* 酒場での主人公交代(WORK 10/12.1)。閉じたら、ここで操作キャラクターを
           切り替える(CH1-EXP X-5)。出撃の一覧へは勝手に進まない */
        state.dialogueKind = null;
        onChapter1JoinTalkClosed();
      } else if(state.dialogueKind==='chapter1Finale'){
        // Chapter 1 の最後の酒場(14-dungeon-road.js)。閉じるだけ ――
        // この先の入口は、酒場の主人の「出撃」に出る(renderScenarioList)
        state.dialogueKind = null;
      } else if(state.dialogueKind==='mansionRubble'){
        /* 洋館・使用人通路の瓦礫。会話が終わってから鍛冶屋が実際に
           退ける ―― 見てから閃く、という順序を崩さないため
           (03-dungeons-mansion-temple.js の playMansionRubbleScene) */
        state.dialogueKind = null;
        playMansionRubbleScene();
      } else if(state.dialogueKind==='mansionInsight'){
        state.dialogueKind = null;
        grantChapter1Skill2();
      } else if(state.dialogueKind==='mansionEscortJoin'){
        /* 作業室での出会い。ここから鍛冶屋が同行する(仕様 8)。
           付いてくる実体は既に部屋に立っているので、プレイヤーの
           斜め後ろへ置き直すだけ(03-dungeons-mansion-temple.js) */
        state.dialogueKind = null;
        state.smithEscort = ESCORT.JOINED;
        repositionManorSmith();
        spawnToast('🔨 鍛冶士が同行するようになった');
      } else if(state.dialogueKind==='mansionFarewell'){
        // ボス撃破 → 正常化 → 再会 のあとの別れ際。工具を回収して脱出する
        state.dialogueKind = null;
        finishMansionFarewell();
      }
      return;
    }
    renderDialogueLine(state.dialogueLines[state.dialogueIndex]);
  }

  function onBossDefeated(boss, levelBefore){
    state.dialogueActive = true; // freeze gameplay immediately
    /* 撃破 → イベント演出 の境界。ここから先のフレームループは
       updatePlayer も updateSwingVFX も呼ばないので、残っている攻撃の
       エフェクトは「消える途中」で固まって画面に残る ―― 境界で明示的に
       畳む(11-combat-actions.js の endCombatPresentation)。
       ボス撃破の経路だけを通るので、通常戦闘には影響しない */
    endCombatPresentation();
    playFinish('bossDown', boss);
    /* ボスの散り際(EFFECT-REBUILD-001): 戦闘の演出を畳んだ後に出す(畳む前に出すと一緒に消える)。
       会話の間も戦闘エフェクトは進む(14-hud-boot.js の会話の分岐の updateCombatVfx)ので、固まらずに消えていく */
    spawnDeathVfx(boss, true);
    // the summoner is gone - its crew goes with it
    if(boss.shockRing){ scene.remove(boss.shockRing); boss.shockRing = null; }
    if(boss.chargeLane){ scene.remove(boss.chargeLane); boss.chargeLane = null; }
    if(boss.key === 'towerWarden') clearTowerBossFx(boss);   // 止刻の輪・残像(時計塔、CLOCKTOWER-001)
    cancelBossPhaseBurstFor(boss);   // 段階移行の爆発の予兆も、撃破の会話の後ろに残さない(CH1-COMP W2-4a)
    boss.special = null;
    enemies.filter(e=>e.summonedBy===boss).forEach(e=>scene.remove(e.group));
    enemies = enemies.filter(e=>e.summonedBy!==boss);
    /* 森の洋館だけは、撃破した瞬間に結果画面へ飛ばさない(仕様 10)。

         撃破 → 怪異が弱まる → 異常空間が解除される → 館の構造が正常化
              → 鍛冶屋と再会 → 短い会話 → 工具・素材を回収 → 二人で脱出

       が終わってから、いつもの結果画面へ渡す。結果画面・報酬・
       BOSS_ENDING_LINES はそのまま再利用しているので、増えたのは
       「その前に一拍置く」ことだけ。 */
    /* 宵待ちの村も、撃破した瞬間に結果画面へ飛ばさない(WORK 7)。

         撃破 → 散らばっていた記憶が水面へ戻る → 最後の記憶
              → 夜が明ける → 二人の短いやりとり

       が終わってから、いつもの結果画面へ渡す。結果画面・報酬・
       BOSS_ENDING_LINES はそのまま再利用していて、増えたのは洋館と同じく
       「その前に一拍置く」ことだけ。 */
    /* 第一章の幽霊船(GHOSTSHIP-REBUILD-002)も、撃破した瞬間に結果画面へ飛ばさない。

         撃破 → 船長が「数が合わない」と認め、鎖を手放す → 錨が海の底へ落ちる
              → 船の構造が元に戻る(本物の船長室へ)→ 昇降口が開いている

       が終わってから結果画面へ渡す。結果画面の「上へ」の後、甲板へ上がって
       縄梯子で小舟へ降りる(gsBeginEscape → gsEscapeDown → returnToTown) */
    if(state.scenarioKey === 'ghostship' && boss.shipCh1){
      gsPlayRelease(boss, ()=>{
        try{ showBossResultScreen(boss, levelBefore); }
        catch(err){
          console.error('showBossResultScreen failed:', err);
          state.dialogueActive = false;
          state.dialogueKind = null;
          clearMovementInput(false);
          spawnLog('⚠️ 結果画面の表示に失敗した。探索は続けられる');
        }
      });
      return;
    }
    if(defersResultScreen(state.scenarioKey)){
      playDuskEpilogue(()=>{
        try{ showBossResultScreen(boss, levelBefore); }
        catch(err){
          console.error('showBossResultScreen failed:', err);
          state.dialogueActive = false;
          state.dialogueKind = null;
          clearMovementInput(false);
          spawnLog('⚠️ 結果画面の表示に失敗した。探索は続けられる');
        }
      });
      return;
    }
    if(state.scenarioKey === 'mansion' &&
       shouldReunite({bossDefeated:true, escort:state.smithEscort})){
      playMansionReunion(()=> {
        try{ showBossResultScreen(boss, levelBefore); }
        catch(err){
          console.error('showBossResultScreen failed:', err);
          state.dialogueActive = false;
          state.dialogueKind = null;
          clearMovementInput(false);
          spawnLog('⚠️ 結果画面の表示に失敗した。探索は続けられる');
        }
      });
      return;
    }
    const wrap = document.getElementById('canvas-wrap');
    wrap.classList.add('victory-blur');
    setTimeout(()=>{
      wrap.classList.remove('victory-blur');
      /* Input is frozen until the victory screen appears. If building that
         screen throws, the freeze is never lifted and the game is dead in the
         player's hands with no way out - so failure here hands control back
         rather than leaving them stuck. */
      try{
        showBossResultScreen(boss, levelBefore);
      }catch(err){
        console.error('showBossResultScreen failed:', err);
        state.dialogueActive = false;
        state.dialogueKind = null;
        clearMovementInput(false);
        spawnLog('⚠️ 結果画面の表示に失敗した。探索は続けられる');
      }
    }, 2000);
  }

  /* =========================================================
     ボス能力習得 ―― ARPG開発アイデアまとめ 13番。
     ボスを撃破すると、そのボスを象徴する受動能力を「習得」できる
     (state.learnedBossAbilities に永続で残る)。ただし同時に「装着」
     できる数には上限(BOSS_ABILITY_SLOTS)があり、鑑定所の専用パネルで
     入れ替える ―― 習得数を無制限に積み上げるのではなく、常に選択を
     迫る設計にしてある(design doc「1周につき1つしか持ち帰れない」の
     精神を、装着数の上限という形で実装した)。
  ========================================================= */
  const BOSS_ABILITIES = {
    /* 森の洋館(Phase 5-A〜D)は「影が人から離れていく」で通してあるので、
       持ち帰るものの名前も影に揃える。効果・値・キー(セーブに残るのは
       bossKey のほう)は一切変えていない ―― 既存の報酬構造への最小接続 */
    mansionBoss:   {name:'離れゆく影', icon:'🕯️', desc:'回避の無敵時間+20%', effect:'dodgeInvuln', value:0.20},
    ghostCaptain:  {name:'船長の海図', icon:'🧭', desc:'ゴールド獲得量+15%', effect:'goldMul', value:0.15},
    waterwayTurtle:{name:'甲羅の加護', icon:'🐢', desc:'被ダメージ-8%', effect:'dmgTakenMul', value:-0.08},
    templeGuardian:{name:'守護神像の重心', icon:'🗿', desc:'体幹削り+12%(自分から与える方)', effect:'staggerDealtMul', value:0.12},
    towerWarden:   {name:'時喰らいの均衡', icon:'⏱️', desc:'必殺ゲージ獲得量+15%', effect:'ultGaugeMul', value:0.15},
    conservatoryBloom:{name:'母樹の芯', icon:'🌸', desc:'最大HP+6%', effect:'maxHpMul', value:0.06},
  };
  const BOSS_ABILITY_SLOTS = 2;   // 同時に装着できるのは2つまで

  /* ---- ボス撃破の3択報酬(装備/スキル/アビリティ) ----
     BOSS_ABILITIESが「常時発動の数値バフ」なのに対し、BOSS_SKILLSは
     「特定の場面で発火するproc(仕掛け技)」にしてキャラクター性を出す。
     アビリティと違って装着枠の制限は設けず、習得すれば常に有効。
     既存の主要な処理フック(フィニッシュ命中/撃破/ダウン/必殺技発動)に
     そのまま相乗りさせているので、新しい入力やUIを増やさずに済む。 */
  const BOSS_SKILLS = {
    mansionBoss:   {name:'影の追い打ち', icon:'🕯️', desc:'フィニッシュ命中時25%の確率で必殺ゲージ+8', hook:'onFinishHit', chance:0.25, value:8},
    ghostCaptain:  {name:'略奪の一撃', icon:'🧭', desc:'敵を倒すたび25%の確率でゴールド+20', hook:'onKillBonus', chance:0.25, value:20},
    waterwayTurtle:{name:'甲羅の反撃', icon:'🐢', desc:'ダウンを取った時、最大HPの3%回復', hook:'onKnockdownHeal', chance:1.0, value:0.03},
    templeGuardian:{name:'崩しの型', icon:'🗿', desc:'フィニッシュ命中時、追加で体幹を30%削る', hook:'onFinishHit2', chance:1.0, value:0.3},
    towerWarden:   {name:'刻の余韻', icon:'⏱️', desc:'必殺技発動の瞬間、スタミナを全回復', hook:'onUltCast', chance:1.0, value:1},
    conservatoryBloom:{name:'開花の癒し', icon:'🌸', desc:'敵を倒すたび、最大HPの1%回復', hook:'onKillHeal', chance:1.0, value:0.01},
  };

  function learnBossSkill(bossKey){
    const def = BOSS_SKILLS[bossKey];
    if(!def) return false;
    if(!state.learnedBossSkills) state.learnedBossSkills = [];
    if(state.learnedBossSkills.includes(bossKey)) return false;
    state.learnedBossSkills.push(bossKey);
    return true;
  }
  // 指定したhookに該当する習得済みスキルをすべて実行する(装着枠は無く、
  // 習得していれば常時発動する)
  function triggerBossSkills(hook, ctx){
    if(!legacyGrowth()) return;   // 第一章(本編)では旧セーブのボススキルを発動しない
    (state.learnedBossSkills||[]).forEach(bossKey=>{
      const def = BOSS_SKILLS[bossKey];
      if(!def || def.hook!==hook) return;
      if(Math.random() > (def.chance!=null?def.chance:1)) return;
      applyBossSkillEffect(def, ctx||{});
    });
  }
  function applyBossSkillEffect(def, ctx){
    switch(def.hook){
      case 'onFinishHit':
        addUltGauge(Math.round(def.value * (ctx.gaugeMul || 1)));   // 詠唱弾はフィニッシュの周期が長い分だけ増やす(core/mage-cast.js)
        spawnToast(`${def.icon} ${def.name}!`, null, 'feedback');
        break;
      case 'onFinishHit2':
        if(ctx.target && ctx.target.postureMax){
          /* 体幹の加算はapplyStaggerResult()へ一本化(Posture Recovery Delay
             対応)。ダウン判定・遅延の更新が他の経路と同じルールで走る。
             この経路には元々大怯びが無かったので applyBigFlinch:false で
             既存の挙動を維持する */
          applyStaggerResult(ctx.target, ctx.target.postureMax*def.value, {applyBigFlinch:false});
        }
        break;
      case 'onKillBonus':
        grantGold(def.value);
        spawnToast(`${def.icon} ${def.name}! 🪙+${def.value}`, null, 'feedback');
        break;
      case 'onKillHeal':
      case 'onKnockdownHeal':
        state.hp = Math.min(state.maxHp, state.hp + Math.round(state.maxHp*def.value));
        break;
      case 'onUltCast':
        state.stamina = state.maxStamina;
        spawnToast(`${def.icon} ${def.name}!`, null, 'feedback');
        break;
    }
  }

  /* ---- ボス「スキル3」―― 能動的に発動できるボス由来の技 ----
     BOSS_ABILITIES(常時バフ)・BOSS_SKILLS(自動proc)はどちらも受動的で、
     「ボスの技をボタンで自分から撃つ」という要望には応えていなかった。
     こちらは3択報酬の4つ目の選択肢として習得し、鑑定所で最大1つだけ
     装着してスキル3ボタン(castBossSkill3, 11-combat-actions.js)で
     使う。効果自体はdealDamageToEnemy/posture/invulnExtraTなど既存の
     仕組みに乗せてあり、新しいダメージ経路は増やしていない */
  const BOSS_ACTIVE_SKILLS = {
    mansionBoss:    {name:'亡霊の一閃', icon:'👻', desc:'一瞬無敵になりながら周囲を強く斬りつける', cd:16},
    ghostCaptain:   {name:'斉射', icon:'🧭', desc:'5方向に砲弾をまとめて放つ', cd:14},
    waterwayTurtle: {name:'甲羅ダイブ', icon:'🐢', desc:'叩きつけて周囲の体幹を崩し、自分も少し回復する', cd:18},
    templeGuardian: {name:'地烈の一撃', icon:'🗿', desc:'周囲にダメージ+特大の体幹崩し', cd:16},
    towerWarden:    {name:'刻の一撃', icon:'⏱️', desc:'周囲を攻撃し、他のスキルの再使用時間を短縮する', cd:20},
    conservatoryBloom:{name:'癒しの開花', icon:'🌸', desc:'自分を回復しつつ周囲にダメージ', cd:18},
  };

  function learnBossActiveSkill(bossKey){
    const def = BOSS_ACTIVE_SKILLS[bossKey];
    if(!def) return false;
    if(!state.learnedBossActiveSkills) state.learnedBossActiveSkills = [];
    if(state.learnedBossActiveSkills.includes(bossKey)) return false;
    state.learnedBossActiveSkills.push(bossKey);
    // 未装着なら自動でスキル3に装着する(1個目は選ぶ手間を挟まない)
    if(!state.equippedBossActiveSkill) state.equippedBossActiveSkill = bossKey;
    return true;
  }

  // スキル3は同時に1つまでなので、選択は「入れ替え」であって「装着/解除」
  // の切り替えではない(ボス能力の2枠選択とはここが違う)
  function setEquippedBossActiveSkill(bossKey){
    if(!state.learnedBossActiveSkills || !state.learnedBossActiveSkills.includes(bossKey)) return;
    state.equippedBossActiveSkill = (state.equippedBossActiveSkill===bossKey) ? null : bossKey;
  }

  function learnBossAbility(bossKey){
    const def = BOSS_ABILITIES[bossKey];
    if(!def) return false;
    if(!state.learnedBossAbilities) state.learnedBossAbilities = [];
    if(state.learnedBossAbilities.includes(bossKey)) return false;   // 既に習得済み
    state.learnedBossAbilities.push(bossKey);
    // 空き枠があれば自動装着。無ければプレイヤーが鑑定所で入れ替える
    if(!state.equippedBossAbilities) state.equippedBossAbilities = [];
    if(state.equippedBossAbilities.length < BOSS_ABILITY_SLOTS){
      state.equippedBossAbilities.push(bossKey);
    }
    return true;
  }

  function toggleEquippedBossAbility(bossKey){
    if(!state.learnedBossAbilities || !state.learnedBossAbilities.includes(bossKey)) return;
    if(!state.equippedBossAbilities) state.equippedBossAbilities = [];
    const idx = state.equippedBossAbilities.indexOf(bossKey);
    if(idx >= 0){
      state.equippedBossAbilities.splice(idx, 1);
    } else {
      if(state.equippedBossAbilities.length >= BOSS_ABILITY_SLOTS){
        spawnToast(`⚠️ ボス能力は同時に${BOSS_ABILITY_SLOTS}つまで。先に外してください`);
        return;
      }
      state.equippedBossAbilities.push(bossKey);
    }
  }

  // 装着中のボス能力から、指定した効果IDの合計値を返す(無ければ0)
  function bossAbilityValue(effect){
    if(!legacyGrowth()) return 0;   // 第一章(本編)では旧セーブのボス能力を効かせない
    if(!state.equippedBossAbilities) return 0;
    let total = 0;
    state.equippedBossAbilities.forEach(key=>{
      const def = BOSS_ABILITIES[key];
      if(def && def.effect===effect) total += def.value;
    });
    return total;
  }

  /* =========================================================
     奥義の環(旧称: スフィア盤) ―― ARPG開発アイデアまとめ 14番「スキル獲得」18番。
     design docが明記する通り、最初から巨大にはせず「攻撃・回避・
     スキル・MP・必殺」あたりの小さな分岐から始めた(第1弾: 2本×3段の
     小盤面)。第2弾でスキル/必殺の2本を追加して4本×3段に、第3弾で
     全4本を6段まで伸ばした ―― 「スフィア盤はもっと長期的に、レベル
     100でもまだまだ残っているくらい」という方針を受けたもの。
     1〜3段目のコストは1/2/3のまま据え置き、4〜6段目は6/10/16と
     一段と重くしてある(4本×(1+2+3+6+10+16)=152pt。レベルアップ毎+1pt
     なので、1本に集中してもレベル100超えまで飲み込み続ける計算)。
     隣接ノードを順番にしか解放できない(前提ノードが必要)ので、
     「どの枝をどこまで伸ばすか」という長期的な選択が生まれる。
     4〜6段目の一部はスキル1(付け替え可能な「スキル」ボタン)・
     スキル2(クラス固有の専用ボタン2)自体を強化する効果にしてあり、
     「スキル1・2の強化も随時解放」という要望に応えている。
     ポイントはレベルアップごとに1点(grantXPを参照)。 */
  /* =========================================================
     奥義の環(スフィア盤)のデータ本体
     ---------------------------------------------------------
     2026-08-30の再設計(ユーザー提供の手描きレイアウト案に基づく):
     「4方向に3本ずつ平行なレーンが伸び、隣接段どうしが総当たりで
     つながる網目」から、「rootから伸びる1本の幹が、要所でだけ枝分かれ
     する疎な木」に組み替えた。旧仕様はrequiresAny=[lane-1,lane,lane+1]
     で全レーンが常に隣と繋がっており、見た目は扇型でも実質「どこへでも
     横移動できる」広い一枚岩だった。新仕様は各ノードが明示した
     requiresAny(基本は単一の親)しか持たず、フォーク地点だけが2〜3個の
     子を持つ。これに合わせてpos.laneも廃止し、pos:{dir,depth,fan}
     (depth=rootからの距離、fan=幹からの角度のずれ)による極座標配置に
     変えた(位置計算はsphereNodePixelPos参照)。depthが増すほどfanの
     角度差が実ピクセル距離としても開いていくので、末広がりの扇形になる。

     方向とその中身の対応は従来通り:
       北 = atk(攻撃)   東 = dodge(回避)
       西 = skill(スキル) 南 = ult(必殺技)

     中身の混在(ユーザー要望): 従来は1系統=1種類の数値倍率だけで
     埋まっていたが、今回は各系統の道の途中に種類の違う強化を混ぜている。
       ・ステ強化: atkMul/staminaCostMul等、既存の汎用倍率
       ・専用技威力強化: variantEffect(retreat/spin/dash) ―― skill系統
       ・新スキル/新必殺技の習得: unlockフィールド(既存の収束点方式を継続)
       ・モーション変化: 数値ではなく動き自体が変わる新設2種
         - atkRangeSphereMul/atkAngleSphereMul: 通常攻撃の間合い/範囲が
           物理的に広がる(attackRangeMul/attackAngleMul、11-combat-actions.js)
         - dodgeAtkWindowSphereMul: 回避攻撃の受付時間が伸びる
           (10-input.jsのdodgeAttackWindowT)
     skill系統だけは元々の設計思想(3レーン=3バリアントへの投資)を保つため
     フォークだけ3方向にしている。いずれか1本を伸ばしきれば新技を会得できる。
  ========================================================= */
  const SPHERE_NODES = {
    root: {name:'目覚め', icon:'✨', cost:0, requires:[], effect:null, desc:'旅の始まり(自動解放)', pos:{dir:null, depth:0, fan:0}},

    // ---- 北: 攻撃(atk)。剛力(生の威力)から、会心(体幹)/疾風(速度)へ分岐 ----
    atk1: {name:'剛力I', icon:'⚔️', cost:1, requiresAny:['root'], pos:{dir:'N', depth:1, fan:0},
      effect:{type:'atkMul', value:0.05}, desc:'攻撃力+5%'},
    atk2: {name:'剛力II', icon:'⚔️', cost:1, requiresAny:['atk1'], pos:{dir:'N', depth:2, fan:0},
      effect:{type:'atkRangeSphereMul', value:0.12}, desc:'【モーション変化】剣筋が伸び、通常攻撃の間合いがわずかに広がる'},
    atk3a: {name:'会心I', icon:'💥', cost:2, requiresAny:['atk2'], pos:{dir:'N', depth:3, fan:-1},
      effect:{type:'staggerDealtSphereMul', value:0.10}, desc:'体幹削り+10%'},
    atk3b: {name:'疾風I', icon:'💨', cost:2, requiresAny:['atk2'], pos:{dir:'N', depth:3, fan:1},
      effect:{type:'atkCooldownMul', value:-0.06}, desc:'攻撃間隔-6%'},
    atk4a: {name:'会心II', icon:'💥', cost:2, requiresAny:['atk3a'], pos:{dir:'N', depth:4, fan:-1.4},
      effect:{type:'staggerDealtSphereMul', value:0.08}, desc:'体幹削り+8%'},
    atk4b: {name:'疾風II', icon:'💨', cost:2, requiresAny:['atk3b'], pos:{dir:'N', depth:4, fan:1.4},
      effect:{type:'dodgeAtkWindowSphereMul', value:0.15}, desc:'【モーション変化】回避攻撃の受付時間+15%(回避直後に攻撃を繋げやすくなる)'},
    atk5a1: {name:'会心III', icon:'💥', cost:3, requiresAny:['atk4a'], pos:{dir:'N', depth:5, fan:-2.2},
      effect:{type:'staggerDealtSphereMul', value:0.14}, desc:'体幹削り+14%'},
    atk5a2: {name:'薙ぎ払い', icon:'🌀', cost:3, requiresAny:['atk4a'], pos:{dir:'N', depth:5, fan:-0.6},
      effect:{type:'atkAngleSphereMul', value:0.25}, desc:'【モーション変化】通常攻撃3段目の斬撃が横薙ぎに変わり、攻撃範囲が大きく広がる'},
    atk5b: {name:'剛力III', icon:'⚔️', cost:3, requiresAny:['atk4b'], pos:{dir:'N', depth:5, fan:1.4},
      effect:{type:'atkMul', value:0.10}, desc:'攻撃力+10%'},

    // ---- 東: 回避(dodge)。俊敏(コスト)から、残影(無敵)/刻の余裕(ゲージ)へ分岐 ----
    dodge1: {name:'俊敏I', icon:'🌬️', cost:1, requiresAny:['root'], pos:{dir:'E', depth:1, fan:0},
      effect:{type:'staminaCostMul', value:-0.10}, desc:'スタミナ消費-10%'},
    dodge2: {name:'残影I', icon:'👤', cost:1, requiresAny:['dodge1'], pos:{dir:'E', depth:2, fan:0},
      effect:{type:'dodgeAtkWindowSphereMul', value:0.15}, desc:'【モーション変化】回避攻撃の受付時間+15%'},
    dodge3a: {name:'残影II', icon:'👤', cost:2, requiresAny:['dodge2'], pos:{dir:'E', depth:3, fan:-1},
      effect:{type:'dodgeInvulnSphereMul', value:0.10}, desc:'回避の無敵時間+10%'},
    dodge3b: {name:'刻の余裕I', icon:'⏳', cost:2, requiresAny:['dodge2'], pos:{dir:'E', depth:3, fan:1},
      effect:{type:'ultGaugeSphereMul', value:0.08}, desc:'必殺ゲージ獲得+8%'},
    dodge4a: {name:'俊敏II', icon:'🌬️', cost:2, requiresAny:['dodge3a'], pos:{dir:'E', depth:4, fan:-1.4},
      effect:{type:'staminaCostMul', value:-0.08}, desc:'スタミナ消費-8%'},
    dodge4b: {name:'刻の余裕II', icon:'⏳', cost:2, requiresAny:['dodge3b'], pos:{dir:'E', depth:4, fan:1.4},
      effect:{type:'ultGaugeSphereMul', value:0.08}, desc:'必殺ゲージ獲得+8%'},
    dodge5a1: {name:'残影III', icon:'👤', cost:3, requiresAny:['dodge4a'], pos:{dir:'E', depth:5, fan:-2.2},
      effect:{type:'dodgeInvulnSphereMul', value:0.14}, desc:'回避の無敵時間+14%'},
    dodge5a2: {name:'俊敏III', icon:'🌬️', cost:3, requiresAny:['dodge4a'], pos:{dir:'E', depth:5, fan:-0.6},
      effect:{type:'staminaCostMul', value:-0.10}, desc:'スタミナ消費-10%'},
    dodge5b: {name:'刻の余裕III', icon:'⏳', cost:3, requiresAny:['dodge4b'], pos:{dir:'E', depth:5, fan:1.4},
      effect:{type:'ultGaugeSphereMul', value:0.10}, desc:'必殺ゲージ獲得+10%'},

    // ---- 西: スキル(skill)。共通強化2段のあと「切り下がり/回転斬り/
    // ダッシュ」3方向へフォーク(3系統への投資という設計思想を維持するため
    // ここだけ3分岐)。いずれか1本を伸ばしきれば新技の会得に届く ----
    skill1: {name:'退き足I', icon:'⬇️', cost:1, requiresAny:['root'], pos:{dir:'W', depth:1, fan:0},
      effect:{type:'skillCDMul', value:-0.08}, desc:'スキルの再使用時間-8%'},
    skill2: {name:'旋風I', icon:'🌀', cost:1, requiresAny:['skill1'], pos:{dir:'W', depth:2, fan:0},
      effect:{type:'barrierHealSphereMul', value:0.15}, desc:'バリアのHP吸収量+15%'},
    skill3a: {name:'切り下がりI', icon:'⬇️', cost:2, requiresAny:['skill2'], pos:{dir:'W', depth:3, fan:-1.6},
      variantEffect:{variant:'retreat', value:0.12}, desc:'「切り下がり」系スキルの威力+12%'},
    skill3b: {name:'回転斬りI', icon:'🌀', cost:2, requiresAny:['skill2'], pos:{dir:'W', depth:3, fan:0},
      variantEffect:{variant:'spin', value:0.12}, desc:'「回転斬り」系スキルの威力+12%'},
    skill3c: {name:'踏込みI', icon:'⚡', cost:2, requiresAny:['skill2'], pos:{dir:'W', depth:3, fan:1.6},
      variantEffect:{variant:'dash', value:0.12}, desc:'溜め技(ダッシュ系)の威力+12%'},
    skill4a: {name:'切り下がりII', icon:'⬇️', cost:2, requiresAny:['skill3a'], pos:{dir:'W', depth:4, fan:-1.6},
      variantEffect:{variant:'retreat', value:0.12}, desc:'「切り下がり」系スキルの威力+12%'},
    skill4b: {name:'回転斬りII', icon:'🌀', cost:2, requiresAny:['skill3b'], pos:{dir:'W', depth:4, fan:0},
      variantEffect:{variant:'spin', value:0.12}, desc:'「回転斬り」系スキルの威力+12%'},
    skill4c: {name:'踏込みII', icon:'⚡', cost:2, requiresAny:['skill3c'], pos:{dir:'W', depth:4, fan:1.6},
      variantEffect:{variant:'dash', value:0.12}, desc:'溜め技(ダッシュ系)の威力+12%'},

    // ---- 南: 必殺技(ult)。力の高まり(威力の芽)から、絶対の一撃(威力)/
    // 満ちる刻(ゲージ)へ分岐 ----
    ult1: {name:'力の高まりI', icon:'🔥', cost:1, requiresAny:['root'], pos:{dir:'S', depth:1, fan:0},
      effect:{type:'atkMul', value:0.05}, desc:'攻撃力+5%'},
    ult2: {name:'満ちる刻I', icon:'⏳', cost:1, requiresAny:['ult1'], pos:{dir:'S', depth:2, fan:0},
      effect:{type:'ultGaugeSphereMul', value:0.10}, desc:'必殺ゲージ獲得+10%'},
    ult3a: {name:'絶対の一撃I', icon:'💫', cost:2, requiresAny:['ult2'], pos:{dir:'S', depth:3, fan:-1},
      effect:{type:'ultDmgSphereMul', value:0.10}, desc:'必殺技威力+10%'},
    ult3b: {name:'満ちる刻II', icon:'⏳', cost:2, requiresAny:['ult2'], pos:{dir:'S', depth:3, fan:1},
      effect:{type:'ultGaugeSphereMul', value:0.08}, desc:'必殺ゲージ獲得+8%'},
    ult4a: {name:'絶対の一撃II', icon:'💫', cost:2, requiresAny:['ult3a'], pos:{dir:'S', depth:4, fan:-1.4},
      effect:{type:'ultDmgSphereMul', value:0.10}, desc:'必殺技威力+10%'},
    ult4b: {name:'力の高まりII', icon:'🔥', cost:2, requiresAny:['ult3b'], pos:{dir:'S', depth:4, fan:1.4},
      effect:{type:'atkMul', value:0.06}, desc:'攻撃力+6%'},
    ult5a1: {name:'絶対の一撃III', icon:'💫', cost:3, requiresAny:['ult4a'], pos:{dir:'S', depth:5, fan:-2.2},
      effect:{type:'ultDmgSphereMul', value:0.14}, desc:'必殺技威力+14%'},
    ult5a2: {name:'満ちる刻III', icon:'⏳', cost:3, requiresAny:['ult4a'], pos:{dir:'S', depth:5, fan:-0.6},
      effect:{type:'ultGaugeSphereMul', value:0.12}, desc:'必殺ゲージ獲得+12%'},
    ult5b: {name:'力の高まりIII', icon:'🔥', cost:3, requiresAny:['ult4b'], pos:{dir:'S', depth:5, fan:1.4},
      effect:{type:'ultDmgSphereMul', value:0.12}, desc:'必殺技威力+12%'},

    // ---- 収束点: 各系統の末端まで届けば習得できる、新スキル/新必殺技の
    // 会得マス。スキルは2つ(スキル1→スキル2の順)、必殺技は1つ。
    // unlockフィールドを持つノードは「強化」ではなく「新スキルの習得」
    // なのでunlockSphereNode側で専用フラグを立てる ----
    skill_cap1: {name:'新技の会得: スキル1', icon:'✨', cost:2,
      requiresAny:['skill4a','skill4b','skill4c'], unlock:'skill1Alt',
      desc:'クラス専用の新しいスキル(専用ボタン)を習得する', pos:{dir:'W', depth:5, fan:0}},
    skill_cap2: {name:'新技の会得: スキル2', icon:'✨', cost:2,
      requiresAny:['skill_cap1'], unlock:'skill2Alt',
      desc:'クラス専用の新しいスキル2を習得する', pos:{dir:'W', depth:6, fan:0}},
    ult_cap: {name:'新技の会得: 必殺技', icon:'✨', cost:2,
      requiresAny:['ult5a1','ult5a2','ult5b'], unlock:'ultAlt',
      desc:'クラス専用の新しい必殺技を習得する', pos:{dir:'S', depth:6, fan:0}},
  };

  function sphereUnlocked(id){ return (state.unlockedSphereNodes||['root']).includes(id); }
  function sphereCanUnlock(id){
    const def = SPHERE_NODES[id];
    if(!def || sphereUnlocked(id)) return false;
    // テストモードはポイント無尽蔵(Phase K)。前提ノードの繋がりは
    // 通常どおり要求するので、盤面の形そのものは検証できる
    if(!state.testMode && (state.spherePoints||0) < def.cost) return false;
    // requiresAny: 網目状の盤面用。いずれか一つでも解放していればよい
    // (OR)。旧来のrequires(AND、今はrootのみが使う空配列)はそのまま
    // 後方互換で残してある
    if(def.requiresAny) return def.requiresAny.some(r=> sphereUnlocked(r));
    return def.requires.every(r=> sphereUnlocked(r));
  }
  function unlockSphereNode(id){
    if(!sphereCanUnlock(id)) return false;
    const def = SPHERE_NODES[id];
    if(!state.testMode) state.spherePoints -= def.cost;
    if(!state.unlockedSphereNodes) state.unlockedSphereNodes = ['root'];
    state.unlockedSphereNodes.push(id);
    sfx('levelUp');
    // unlockフィールドを持つノードは「強化」ではなく「新スキルの習得」
    // なので、専用フラグを立てるだけで済ませる(実際の切り替えは
    // スキルタブ側でこのフラグを見て選択肢を出す)
    if(def.unlock){
      if(def.unlock==='skill1Alt') state.unlockedSkill1Alt = true;
      else if(def.unlock==='skill2Alt') state.unlockedSkill2Alt = true;
      else if(def.unlock==='ultAlt') state.unlockedUltAlt = true;
      spawnToast(`${def.icon} 新しい技を習得した!`, null, 'system');
    } else {
      spawnLog(`${def.icon} スフィア「${def.name}」を解放!`);
    }
    recomputeStats();
    return true;
  }

  /* ---- スフィア盤の全リセット(有償) ----
     ステータスの割り振り直し(鑑定所)は既に無償で出来るのに対し、
     スフィア盤は「ビルドを考えるのも遊びのうち」という位置づけなので、
     気軽に何度もやり直されすぎないよう、投資したpt総量に応じたゴールドを
     取る。使ったptは全額スフィアポイントとして返し、新技解放フラグ
     (unlockedSkill1/2/UltAlt)や選択中の派生技も、解放が外れることに
     合わせてデフォルトへ戻す。 */
  function sphereSpentTotal(){
    return (state.unlockedSphereNodes||['root']).reduce((sum,id)=>{
      if(id==='root') return sum;
      const def = SPHERE_NODES[id];
      return sum + (def ? def.cost : 0);
    }, 0);
  }
  function sphereRespecCost(){
    const spent = sphereSpentTotal();
    return spent > 0 ? Math.max(200, spent * 50) : 0;
  }
  function respecSphere(){
    const spent = sphereSpentTotal();
    if(spent <= 0) return false;
    const cost = sphereRespecCost();
    if(state.inventory.gold < cost){ spawnToast('🪙 ゴールドが足りない'); return false; }
    state.inventory.gold -= cost;
    state.spherePoints = (state.spherePoints||0) + spent;
    state.unlockedSphereNodes = ['root'];
    state.unlockedSkill1Alt = false;
    state.unlockedSkill2Alt = false;
    state.unlockedUltAlt = false;
    // 装備中だった派生技の解放も外れるので、対応する選択をデフォルトへ戻す
    // (セーブ復元時の検証ロジックと同じ考え方)
    const variants = CHARGE_VARIANTS_BY_CLASS[selectedClass] || {};
    const chosenVariant = variants[state.skillChoice];
    if(chosenVariant && chosenVariant.unlockKey) state.skillChoice = 'retreat';
    if(state.skill2Choice === 'alt') state.skill2Choice = 'default';
    if(state.ultChoice === 'alt') state.ultChoice = 'default';
    sphereSelectedNode = 'root';
    recomputeStats();
    spawnLog(`🌀 スフィア盤をリセットした(${spent}pt還元)`);
    sfx('levelUp');
    return true;
  }

  // 解放済みノードのうち、指定した効果typeの合計値を返す
  function sphereValue(type){
    if(!legacyGrowth()) return 0;   // 第一章(本編)では旧セーブのスフィア盤を効かせない
    const unlocked = state.unlockedSphereNodes || ['root'];
    let total = 0;
    unlocked.forEach(id=>{
      const def = SPHERE_NODES[id];
      if(def && def.effect && def.effect.type===type) total += def.effect.value;
    });
    return total;
  }
  // sphereValueの「装着中の技を問わず効く汎用倍率」とは別に、指定した
  // バリアント(variant.key、例:'retreat'/'spin'/'dash')だけに効く強化の
  // 合計値を返す。「あるスキルを強化すると、その技を使いたくなる」
  // (skill4以降の設計方針)を実現する仕組み
  function sphereVariantBonus(variantKey){
    if(!legacyGrowth()) return 0;
    const unlocked = state.unlockedSphereNodes || ['root'];
    let total = 0;
    unlocked.forEach(id=>{
      const def = SPHERE_NODES[id];
      if(def && def.variantEffect && def.variantEffect.variant===variantKey) total += def.variantEffect.value;
    });
    return total;
  }

  /* ---- ボス撃破の3択報酬 ----
     スキル/アビリティは「そのボスにつき一つずつ」なので、両方取得済みに
     なった以降は選択肢が装備(追加の固有装備ロール)一つだけになる。
     早い段階で強力な武器が欲しければ装備を選ぶのも有効な戦略、という
     ことでスキル/アビリティより先に装備を選んでも構わない設計にしてある。 */
  function renderBossChoicePanel(bossKey){
    const panel = document.getElementById('boss-choice-panel');
    if(!panel) return;
    // 前回のボス撃破で付いた 'resolved' はここでしか外れない(innerHTMLの
    // 差し替えは子要素だけを作り直し、panel自身のクラスには触れないため)。
    // 外し忘れると、最初に1回選んだ後は毎回このガードで弾かれ続け、
    // パネルは表示されるのにクリックしても一切反応しなくなる
    // (「洋館以外のボス報酬が選べない」の実体はこれ - 洋館が最初の
    // ダンジョンなので、そこで最初の1回を消費してしまう)
    panel.classList.remove('resolved');
    const hasSkill = BOSS_SKILLS[bossKey];
    const hasAbility = BOSS_ABILITIES[bossKey];
    const hasActiveSkill = BOSS_ACTIVE_SKILLS[bossKey];
    const skillLearned = (state.learnedBossSkills||[]).includes(bossKey);
    const abilityLearned = (state.learnedBossAbilities||[]).includes(bossKey);
    const activeSkillLearned = (state.learnedBossActiveSkills||[]).includes(bossKey);
    const options = [];
    options.push({key:'gear', icon:'⚔️', name:'固有装備', desc:'この強敵の名を冠した装備をもう一つ手に入れる'});
    if(hasSkill && !skillLearned) options.push({key:'skill', icon:hasSkill.icon, name:hasSkill.name, desc:hasSkill.desc});
    if(hasAbility && !abilityLearned) options.push({key:'ability', icon:hasAbility.icon, name:hasAbility.name, desc:hasAbility.desc});
    if(hasActiveSkill && !activeSkillLearned) options.push({key:'activeSkill', icon:hasActiveSkill.icon, name:'【スキル3】'+hasActiveSkill.name, desc:hasActiveSkill.desc});

    if(options.length <= 1){
      if(options.length===1){
        // スキル/アビリティを全て習得済みで、残る選択肢が装備しか無い場合。
        // 選ぶ手間は無いが、パネルごと消してトースト一つだけにすると
        // 「クリア演出のどさくさで何も貰えなかったように見える」ため、
        // 通常の3択と同じカードUIを1枚だけ「選択済み」で表示し、
        // 報酬が確かに付いたことを視覚的にも分かるようにする
        const o = options[0];
        panel.style.display = 'block';
        panel.innerHTML = `<div class="boss-choice-title">🎁 撃破報酬</div>
          <div class="boss-choice-options">
            <div class="boss-choice-card picked" data-choice="${o.key}">
              <div class="boss-choice-icon">${o.icon}</div>
              <div class="boss-choice-name">${o.name}</div>
              <div class="boss-choice-desc">${o.desc}</div>
            </div>
          </div>`;
        panel.classList.add('resolved');
        grantBossChoiceReward(bossKey, 'gear');
      } else {
        panel.style.display = 'none';
      }
      return;
    }
    panel.style.display = 'block';
    panel.innerHTML = `<div class="boss-choice-title">🎁 撃破報酬を1つ選ぼう</div>
      <div class="boss-choice-options">` +
      options.map(o=>`<div class="boss-choice-card" data-choice="${o.key}">
        <div class="boss-choice-icon">${o.icon}</div>
        <div class="boss-choice-name">${o.name}</div>
        <div class="boss-choice-desc">${o.desc}</div>
      </div>`).join('') +
      `</div>`;
    panel.querySelectorAll('[data-choice]').forEach(card=>{
      card.addEventListener('click', ()=>{
        if(panel.classList.contains('resolved')) return;   // 一度選んだら確定
        panel.classList.add('resolved');
        panel.querySelectorAll('[data-choice]').forEach(c=> c.classList.toggle('picked', c===card));
        grantBossChoiceReward(bossKey, card.dataset.choice);
      });
    });
  }

  function grantBossChoiceReward(bossKey, choice){
    if(choice==='skill'){
      if(learnBossSkill(bossKey)){
        const def = BOSS_SKILLS[bossKey];
        spawnToast(`${def.icon} スキル「${def.name}」を習得!`, null, 'system');
        sfx('levelUp');
      }
    } else if(choice==='ability'){
      if(learnBossAbility(bossKey)){
        const def = BOSS_ABILITIES[bossKey];
        const equipped = (state.equippedBossAbilities||[]).includes(bossKey);
        spawnToast(`${def.icon} アビリティ「${def.name}」を習得!` + (equipped ? '' : '(鑑定所で装着できます)'), null, 'system');
        sfx('levelUp');
      }
    } else if(choice==='activeSkill'){
      if(learnBossActiveSkill(bossKey)){
        const def = BOSS_ACTIVE_SKILLS[bossKey];
        const equipped = state.equippedBossActiveSkill===bossKey;
        spawnToast(`${def.icon} 【スキル3】「${def.name}」を習得!` + (equipped ? '' : '(鑑定所で装着できます)'), null, 'system');
        sfx('levelUp');
      }
    } else {
      const item = rollBossSignatureGear(bossKey, state.level);
      addEquipmentItem(item);
      spawnLog('⚔️ 固有装備を手に入れた!(鑑定所で確認できます)');
      sfx('levelUp');
    }
  }


  function showBossResultScreen(boss, levelBefore){
    state.lastDefeatedBossKey = boss.key;
    const xpBefore = levelBefore!=null ? levelBefore : state.level;
    const loot = boss.rewardLoot || {type:'gem', name:'戦利品', icon:'💎', color:0x6fd1e6};
    // repeat clears pay better and drop more gear - this is the reason to farm
    state.bossClears[boss.key] = (state.bossClears[boss.key]||0) + 1;
    const clears = state.bossClears[boss.key];
    const scKey = state.scenarioKey;
    const starsBefore = scKey ? scenarioStars(scKey) : 1;
    // a first clear is worth a free ability rank - the reward for going
    // somewhere new rather than farming somewhere familiar
    const firstClear = grantFirstClearRank(scKey);
    if(scKey) state.scenarioClears[scKey] = (state.scenarioClears[scKey]||0) + 1;
    /* 酒場が変わる最初のきっかけ。洋館から戻ると、屋敷で出会った鍛冶士が
       酒場の一角を間借りして店を開く。以降 buildTavern() が本人と炉を建てる
       (それまでは同じ場所に仮設の作業台が置いてある) */
    if(scKey === 'mansion' && !state.smithJoined) state.smithJoined = true;
    if(firstClear){ sfx('levelUp'); spawnToast('🏅 初制覇! 「習得の証」を手に入れた'); }
    // ボス撃破の3択報酬(装備/スキル/アビリティ)。renderBossChoicePanel()が
    // 未取得の選択肢だけを出し、両方取得済みなら装備一択になる
    // (=周回を重ねるほど自然と装備固定の周回になる、という設計)
    if(scKey) recordRouteCombo(scKey, state.routePath);
    const routeProgress = scKey ? routeComboProgress(scKey) : null;
    /* Chapter 1 の本編は一本道で、クリアしたシナリオへは戻れない(WORK 11)。
       「次回から敵が強くなる」「次はこちらも(別の経路)」は、もう一度来る
       前提の案内なので、本編のシナリオでは出さない(WORK 12) */
    const noReturn = !!scKey && isMainlineScenario(scKey);
    const routeSuggestion = (!noReturn && routeProgress && routeProgress.done < routeProgress.total) ? routeSuggestUnseen(scKey) : null;
    const starsAfter = scKey ? scenarioStars(scKey) : 1;
    const streakMul = 1 + Math.min(1.5, (clears-1)*0.18);   // +18% per clear, caps at +150%
    const goldGain = Math.round((35 + Math.floor(Math.random()*25)) * streakMul);
    addItem(loot);
    grantGold(goldGain);
    document.getElementById('clear-desc').innerHTML =
      `${boss.clearName || '強敵'}を打ち倒した。<br>${boss.clearFlavor || ''}`;

    const lootDiv = document.getElementById('result-loot');
    /* Chapter 1 の本編(WORK 12.1)には、経験値・ランダムな固有装備・
       周回(難易度の★・経路の踏破・討伐回数)が無い。結果画面に出すのは
       ゴールドと、そのボスが残していった品だけ。旧来の行はテストモード
       (開発用)でだけ出る */
    const legacy = legacyGrowth();
    const leveledUp = legacy && state.level > xpBefore;
    let gearDrop = null, bonusDrop = null;
    if(legacy){
      gearDrop = rollBossSignatureGear(boss.key, state.level);
      addEquipmentItem(gearDrop);
      // from the 3rd clear onward a second signature piece drops, so completing
      // a boss's 3-slot set gets faster the more you commit to it
      if(clears >= 3){
        bonusDrop = rollBossSignatureGear(boss.key, state.level);
        addEquipmentItem(bonusDrop);
      }
    }
    lootDiv.innerHTML =
      (legacy ? `<div class="result-loot-row"><span>経験値</span><span>+${boss.xp||150}${leveledUp?' (Lv.'+state.level+'に上昇!)':''}</span></div>` : '') +
      `<div class="result-loot-row"><span>🪙 ゴールド</span><span>+${goldGain}</span></div>` +
      // WI-A5: Chapter 1 では付与されない素材(💎/🔩)の行は出さない。名前はそのまま
      ((legacy || LEGACY_LOOT_TYPES.indexOf(loot.type) < 0) ? `<div class="result-loot-row"><span>${loot.icon} ${loot.name}</span><span>×1</span></div>` : '') +
      (gearDrop ? `<div class="result-loot-row"><span>${gearDrop.identified?gearDrop.icon:'❓'} ${gearDrop.identified?gearDrop.name:'未鑑定の装備'}</span><span>Lv.${gearDrop.itemLevel}</span></div>` : '') +
      (bonusDrop ? `<div class="result-loot-row"><span>❓ 未鑑定の装備(周回報酬)</span><span>Lv.${bonusDrop.itemLevel}</span></div>` : '') +
      (!noReturn ? `<div class="result-loot-row"><span>討伐回数</span><span>${clears}回目${streakMul>1?' (報酬 x'+streakMul.toFixed(2)+')':''}</span></div>` : '') +
      (firstClear
        ? `<div class="result-loot-row result-first"><span>初制覇</span>` +
          `<span>🏅 習得の証 x1 <b>スキルを1段階強化できる</b></span></div>`
        : '') +
      (scKey && !noReturn
        ? `<div class="result-loot-row"><span>難易度</span><span>${starLabel(starsAfter)}` +
          (starsAfter>starsBefore
            ? ' <b>次回から敵が強くなる!</b>'
            : (starsAfter>=MAX_STARS ? ' (最高難易度)' : '')) + `</span></div>`
        : '') +
      (routeProgress && !noReturn
        ? `<div class="result-loot-row"><span>分岐踏破</span><span>${routeProgress.done} / ${routeProgress.total} 経路` +
          (routeProgress.done>=routeProgress.total ? ' <b>全経路踏破!</b>' : '') + `</span></div>` +
          (routeSuggestion
            ? `<div class="result-loot-row result-route-hint"><span>次はこちらも</span><span>${routeSuggestion}</span></div>`
            : '')
        : '');

    /* ボス撃破の3択(固有装備/スキル/アビリティ)と、レベルアップの振り分けは
       旧ハクスラ系。Chapter 1 の本編では出さない(WORK 12.1) */
    const choicePanel = document.getElementById('boss-choice-panel');
    if(legacy) renderBossChoicePanel(boss.key);
    else if(choicePanel) choicePanel.style.display = 'none';

    const remaining = diceTotal - allocPointsSpent(allocPoints);
    const panel = document.getElementById('result-stat-panel');
    if(legacy && remaining>0){
      panel.style.display = 'block';
      refreshResultStatPanel();
    } else {
      panel.style.display = 'none';
    }

    // when the boss isn't the end of the scenario, carrying on is the point
    const contBtn = document.getElementById('clear-continue-btn');
    const backBtn = document.getElementById('clear-return-btn');
    const carryOn = boss.endsRun === false;
    state.pendingAfterDefeat = boss.afterDefeat || null;
    if(contBtn){
      contBtn.style.display = carryOn ? '' : 'none';
      contBtn.textContent = boss.afterDefeat === 'ghostshipEscape' ? '上へ'
                          : boss.afterDefeat ? '……!?' : '探索を続ける';
    }
    if(backBtn) backBtn.style.display = carryOn ? 'none' : '';
    /* 勝利の顔(FINALIZATION-002 の決定、CHARACTER-REBUILD-009): 主人公が剣士の顔の時だけ、結果画面を出す前に 1.2 秒、
       顔と上半身(喜び)。報酬・表示の中身はここまでで決まっていて変えない。それ以外と開発用の見本(UI_PREVIEW_BOSS)は
       withVictoryFace がすぐ呼ぶ */
    withVictoryFace(()=> document.getElementById('clear-overlay').classList.add('active'), boss !== UI_PREVIEW_BOSS);
  }

  function refreshResultStatPanel(){
    STAT_KEYS.forEach(k=>{
      const el = document.getElementById('ralloc-'+k);
      if(el) el.textContent = allocPoints[k];
    });
    const remaining = diceTotal - allocPointsSpent(allocPoints);
    document.getElementById('ralloc-remaining').textContent = remaining;
  }

  /* 全滅ペナルティ: 中途撤退(70%ボーナスを持ち帰れる)と明確な差をつけるため、
     全滅時は所持ゴールドの一部を失う。撃破で得たXP・装備は失わない
     (装備ロストは理不尽さが強すぎるため見送った)。 */
  const DEFEAT_GOLD_LOSS_MUL = 0.3;

  let testModeSurviveMsgT = 0;
  function triggerPlayerDown(){
    /* テストモード(Combat Test Arena)では戦闘不能にならず、HP1で踏み止まる。
       敵の攻撃・パニッシュ窓・Perfect Braceなどを繰り返し試す場に、
       戦闘不能画面と街への強制帰還を挟みたくないため。全ての被ダメ経路が
       最終的にここへ来る(呼び出し側は state.hp<=0 でこれを呼ぶ)ので、
       1箇所の門番で足りる */
    if(state.testMode){
      state.hp = 1;
      const now = performance.now();
      if(now - testModeSurviveMsgT > 2000){
        testModeSurviveMsgT = now;
        emitArenaFeedback('TEST MODE', 'HP1で生存(戦闘不能にならない)');
      }
      return;
    }
    if(state.dialogueActive) return;
    state.dialogueActive = true;
    const goldLost = Math.round((state.inventory.gold||0) * DEFEAT_GOLD_LOSS_MUL);
    if(goldLost > 0) state.inventory.gold -= goldLost;
    const penaltyLine = document.getElementById('down-penalty-line');
    if(penaltyLine) penaltyLine.textContent = goldLost > 0 ? `所持金を🪙${goldLost}失った……` : '';
    const boss = enemies.find(e=>e.isBoss && e.triggered && !e.dead);
    if(boss){
      cancelBossPhaseBurstFor(boss);   // 予兆を捨ててから発光を戻す(CH1-COMP W2-4a)
      boss.triggered = false;
      boss.hp = boss.hpMax;
      boss.dead = false;
      boss.phase = 1;
      boss.atkWindup = false; boss.body.scale.set(1,1,1);
      boss.body.material.emissiveIntensity = 0.22;
      boss.group.visible = true;
      boss.group.position.copy(boss.basePos);
      const gateKey = boss.bossDoorKey;
      if(gateKey) unlockDoor(getDoor(gateKey));
    }
    document.getElementById('down-overlay').classList.add('active');
  }

  const TOWN_POS = new THREE.Vector3(0,0,15);
  const TOWN_RADIUS = 7;

  function resetDungeon(){
    // the gauntlet mobs are built on the fly, so a retry clears them out and
    // starts the run of five again from the top
    enemies.filter(e=>e.roomTag==='waterwayGauntlet').forEach(e=>scene.remove(e.group));
    enemies = enemies.filter(e=>e.roomTag!=='waterwayGauntlet');
    resetGauntlet();
    state.mageOrbs.forEach(orb=>scene.remove(orb.mesh));
    state.mageOrbs = [];
    enemies.forEach(en=>{
      if(en.shockRing){ scene.remove(en.shockRing); en.shockRing = null; }
      if(en.chargeLane){ scene.remove(en.chargeLane); en.chargeLane = null; }
      en.special = null; en.specialCD = undefined; en.specialPhase = null;
      if(en.body && en.bodyScale) en.body.scale.copy(en.bodyScale);
    });
    // summoned crew shouldn't linger between attempts
    enemies.filter(e=>e.summonedBy).forEach(e=>scene.remove(e.group));
    enemies = enemies.filter(e=>!e.summonedBy);
    enemies.forEach(en=>{
      if(en.dormant){
        en.group.visible = false; en.dead = false; en.hp = en.hpMax;
        en.group.position.copy(en.basePos);
        return;
      }
      en.dead = false; en.hp = en.hpMax; en.group.visible = true;
      en.group.position.copy(en.basePos);
      en.group.rotation.x = 0; en.group.rotation.z = 0;
      en.dying = false; en.hurtT = 0;
      if(en.isBoss){ clearBossVfx(en); en.guardT = 0; en.specialCD = 5; }
      en.wanderT = 0; en.chargeState = 'idle';
      en.fireCharging = false; en.fireChargeT = 0;
      if(!en.isBoss){
        // Arenaの全リセットでは敵対状態も守護型の溜めも仕切り直す
        // (ボスは下の分岐で従来どおり en.triggered=false に戻す)
        en.triggered = !!en.dummy; en.leashT = 0;
        en.guardHoldT = 0; en.guardBreakCD = 0; en.guardBreak = false;
      }
      if(!en.isBoss && en.body && en.bodyScale) en.body.scale.copy(en.bodyScale);
      en.lastPos = null; en.strideT = Math.random()*6.28; en.flinch = 0; en.react = null;
      if(en.mob){
        en.mob.legs.forEach(l=>{ l.rotation.x = 0; l.position.y = 0.24; });
        if(en.mob.neck) en.mob.neck.rotation.set(0,0,0);
      }
      if(en.isBoss){
        en.triggered = false;
        en.phase = 1;
        if(en.echoMove) dropEchoMove(en);
        if(en.key === 'towerWarden') clearTowerBossFx(en);
        en.atkWindup = false;
        if(en.bodyScale) en.body.scale.copy(en.bodyScale);
        en.body.material.emissiveIntensity = 0.22;
      }
    });
    chests.forEach(c=>{
      c.opened = false; c.lidAngle = 0; c.awake = false;
      if(c.lidPivot) c.lidPivot.rotation.x = 0;
      if(c.isMimic){
        c.revealed = false;
        c.group.visible = true;
        c.group.position.x = c.pos.x; c.group.rotation.z = 0;
      }
    });
    itemDrops.forEach(d=>scene.remove(d.mesh)); itemDrops = [];
    projectiles.forEach(p=>scene.remove(p.mesh)); projectiles = [];
    resetMapObjectives();
    closeAllDoors();
  }

  /* =========================================================
     中途撤退 ―― ARPG開発アイデアまとめ 11番。
     「もう少し進むか、帰るか」という緊張感を作るための仕組み。
     全滅(triggerPlayerDown→down-return-btn)は何のボーナスも無く帰るだけ
     だが、自分の意思で撤退すればこのダンジョンでの撃破数に応じた
     ボーナス(XP・ゴールド)を持ち帰れる。ボス撃破によるクリア報酬とは
     完全に別枠(あちらは別の returnToTown(false) 経路から呼ばれる)。
  ========================================================= */
  const RETREAT_XP_PER_KILL = 4;
  const RETREAT_GOLD_PER_KILL = 8;
  const RETREAT_BONUS_MUL = 0.7;   // 設計doc「帰還→報酬70%」に対応

  function retreatBonusPreview(){
    const kills = state.sortieKills||0;
    return {
      kills,
      xp: Math.round(kills * RETREAT_XP_PER_KILL * RETREAT_BONUS_MUL),
      gold: Math.round(kills * RETREAT_GOLD_PER_KILL * RETREAT_BONUS_MUL),
    };
  }

  function performRetreat(){
    const bonus = retreatBonusPreview();
    if(bonus.kills > 0){
      grantXP(bonus.xp);
      const finalGold = grantGold(bonus.gold);
      // WI-A1: Chapter 1 に XP は無い。実際に得たゴールドだけを出す
      spawnLog(legacyGrowth() ? `🏳️ 撤退ボーナス: XP+${bonus.xp} 🪙+${finalGold}` : `🏳️ 撤退ボーナス: 🪙+${finalGold}`);
    }
    returnToTown(false);
  }

  function returnToTown(isDefeat){
    fadeTransition(()=> returnToTownNow(isDefeat));
  }

  function returnToTownNow(isDefeat){
    clearScenarioTimer();   // クリア・撤退・全滅・タイムアップ、どの経路で戻っても次のシナリオへ持ち越さない
    buildWorld('tavern'); // dispose the scenario world, rebuild the tavern
    if(guestCompanion) guestCompanion.waitAt = null;   // 合流待ちのまま酒場へ戻っても、隣に立つ(WORK 12.1)
    state.pos.set(0,0,10);
    state.vel.set(0,0,0);
    state.yVel = 0; state.grounded = true; state.facing = 0;
    state.camYaw = Math.PI*0.75; // always southeast in the tavern
    state.dodging = false; state.dodgeAttackQueued = false; state.invulnerable = false;
    state.barrierActive = false; state.barrierT = 0;   // ダンジョンから戻る途中でバリア中だった場合の後始末
    state.braceCounterT = 0;
    state.dodgeCD = 0; state.attackCD = 0;   // 必殺ゲージは戦闘performanceの蓄積なので、酒場帰還時にリセットしない
    // clear any half-finished attack/skill input, otherwise a swing left
    // pending from the dungeon fires the moment we land in the tavern
    state.swinging = false; state.swingT = 0; state.skillAnim = null; state.attackLunge = null; state.moveClip = null; state.pendingSwing = null; state.pendingMoveSfx = null; state.berserkerLock = null;
    state.ultAiming = false; state.ultSweep = null; clearUltShot(); calmHawk(); clearHawkMarks(); state.ultBurst = null; state.pendingUlt = null; hideUltMarker();
    state.executeT = 0; state.executeTarget = null; state.pendingExecution = null;   // 処刑の保留(Phase 4)
    state.skillCharging = false; state.skillChargeT = 0; state.skillCD = 0; state.skill2CD = 0;
    attackHeldStart = null; skillHeldStart = null;
    /* 武器も収納状態へ戻す(仕様 20)。戦闘態勢が残ったままダンジョンを
       出ると、酒場に武器を抜いたまま現れてしまう ―― 上の swinging /
       ultAiming の後始末と同じ理由で、ここ1箇所に足しておく */
    state.combatStanceT = 0; resetWeaponState(state.weapon);
    state.paralyzed = false; state.paralyzeT = 0; state.paralyzeInvulnT = 0;
    state.launch = null;
    if(isDefeat){
      state.hp = Math.max(1, Math.round(state.maxHp*0.5));
    } else {
      state.hp = state.maxHp;
      state.mp = state.maxMp;
    }
    closeAllDoors(); // re-seal everything: pick a scenario in town to sortie again
    state.sortied = false;
    /* Chapter 1 の主人公交代はここで起きる(WORK 10)。酒場が境界。
       進行が一段進んでいなければ何もしないので、撤退・全滅で戻ったときは
       顔ぶれもそのまま ―― 例外は道の途中(影の旅人と出会ったあと)で
       戻った場合で、道を終えるまでは盗賊＋弓師へ戻る(一幕は出さない) */
    const wasScenario = state.scenarioKey;
    advanceChapter1Cast({rebuild:true, announce:!isDefeat});
    repositionAlliesToPlayer();
    camera.position.copy(state.pos).add(getCamOffset());
    saveGame();   // town is always a safe checkpoint - retreat, clear, or defeat alike
    /* Chapter 1 の終わり(WORK 11)。道を終えて戻った、その一度だけ */
    if(!isDefeat && consumeChapter1Finale()) playChapter1Finale();
    /* 幽霊船から帰った時の会話(テストモードだけ。本編は帰還の会話が同じ行を出す。GHOSTSHIP-REBUILD-003) */
    else if(!isDefeat && gsPlayHomecoming()){}
    /* 死亡(WORK 11 §5)。進行は巻き戻さず、同じシナリオをもう一度 ――
       酒場の主人のところで出せるのも、そのシナリオひとつだけ */
    else if(isDefeat && !state.testMode && wasScenario && wasScenario === chapter1Next(state.scenarioClears)){
      const def = SCENARIO_DEFS.find(sc=> sc.key === wasScenario);
      if(def) spawnLog(`${def.name}へ、もう一度。店主に声をかければ出られる`);
    }
  }

  document.getElementById('dialogue-overlay').addEventListener('click', advanceDialogue);

  document.querySelectorAll('[data-rstat]').forEach(btn=>{
    const stat = btn.dataset.rstat;
    const isPlus = btn.classList.contains('plus');
    bindRepeatButton(btn, ()=>{
      const remaining = diceTotal - allocPointsSpent(allocPoints);
      if(isPlus){
        if(remaining<=0) return false;
        allocPoints[stat]++;
      } else {
        if(allocPoints[stat]<=0) return false;
        allocPoints[stat]--;
      }
      refreshResultStatPanel();
      return true;
    });
  });

  const BOSS_ENDING_LINES = {
    mansionBoss: [
      '椅子の上に、一瞬だけ、男の顔が見えた。',
      '「ああ。……腹が、減ったな」',
      'それだけ言って、上着だけが椅子に残った。'
    ],
    ghostCaptain: [
      '「港が……見える……」――船長が最後に、そう呟いた。',
      '船体が静かに霧の中へと沈んでいく。乗組員の姿も、次々と海へ溶けていった。',
      '「……ようやく、帰れる。」',
      '幽霊船は消え去り、辺りには元の静かな海だけが残った。港に戻った後、上着のポケットに、錆びついた鎖の欠片が一つ入っていた。'
    ],
    waterwayTurtle: [
      '巨体が沈んだ水路は、驚くほど静かだった。',
      '足元の排水口から、微かに潮の匂いが漂ってくる。',
      '這うようにしてその中を進むと、やがて頭上に光が差し込んだ。',
      '気づけば、埠頭のコンクリートの上に横たわっていた。',
      '……あれは、夢だったのだろうか。'
    ],
    templeGuardian: [
      '巨躯が膝を折り、砂となって崩れていく。',
      '「……守る……者……もう……いない……」――消え入るような声を最後に、動きが止まった。',
      '祭壇の傍ら、守護神像のいた場所に、小さな花が一輪だけ咲いていた。',
      '振り返らずに祭壇を後にした。'
    ],
    conservatoryBloom: [
      '巨大な蕾が、ゆっくりと崩れて土に還っていく。',
      '崩れゆく根の間から、乾いた白衣の切れ端がいくつも覗いていた。',
      '最後に、地面に小さな芽が一つだけ残る。',
      'かすかに、声が聞こえた気がした。「……ありがとう。」'
    ],
    duskEcho: [
      '村は静かなままだった。誰も戻ってこないし、誰かが戻ってくる気配もない。',
      'ただ、干したままの網も、直しかけの舟も、空の棚も、そこに残っている。',
      '人がいなくても、そこで暮らしていたことまでは消えていない。',
      '水面はもう、何も映していなかった。'
    ]
  };

  // ボス戦中、HPが一定割合を下回った瞬間に一度だけ流れる短い台詞/描写。
  // 各ダンジョンの既存ロア(境界の研究者=助手を人へ戻す方法への執着/
  // 帰港を望む船長=呪われた錨を手放せない/水路の主=夢とも知れぬ
  // 気配/守護神像=神殿を守るという使命だけを全うする/母樹=取り込んだ者を
  // 記憶ごと永遠に生かそうとする/時喰らい=時を進ませない)に紐づけ、鎧を
  // 削るだけの戦闘に「何かへの執着」を仄めかす。updateBossBark()から
  // spawnToast()で表示する。
  const BOSS_BARK_LINES = {
    mansionBoss: {
      hi: '「私が何をしているのか、自分でも見えていないのだ……」',
      lo: '「……頼む。もう、誰も来ないでくれ……」'
    },
    ghostCaptain: {
      hi: '「まだだ……まだ、この錨を手放すわけにはいかない……」',
      lo: '「この船を、降りることは……許されぬのだろう……」'
    },
    waterwayTurtle: {
      hi: '巨大な瞳が、こちらを値踏みするように細められた。',
      lo: '水路全体が、何かに抗うように激しく波打った。'
    },
    templeGuardian: {
      hi: '「侵入者を……排除、せねば……」――声にならない声が、石の隙間から漏れる。',
      lo: '「まだ……務めは……終わっていない……」'
    },
    conservatoryBloom: {
      hi: '無数の蔓がざわめき、幾つもの声が混ざり合う。「……先生……」「……助けて……」',
      lo: '「まだ……終わらせない……皆、ここにいれば……ずっと、一緒だ……」'
    },
    towerWarden: {
      hi: '「進ませるな……あの子が、まだ……戻っていない……」',
      lo: '「頼む……鐘だけは……鳴らさせないでくれ……」'
    },
    duskEcho: {
      hi: '重なった声が、いくつも途中で切れる。「網は」「舟は」「棚が」「水門は」',
      lo: '「……まだ、誰も来ない」――同じ一言だけが、何度も返ってくる。'
    }
  };

  document.getElementById('clear-return-btn').addEventListener('click', ()=>{
    document.getElementById('clear-overlay').classList.remove('active');
    recomputeStats();
    // 第一章の幽霊船の船長は endsRun:false(ここを通らない)。旧い船(旧成長・周回)だけが「港が……見える……」
    let endingLines = BOSS_ENDING_LINES[state.lastDefeatedBossKey];
    state.lastDefeatedBossKey = null;
    if(endingLines){
      state.dialogueActive = true;
      state.dialogueBoss = null;
      state.dialogueKind = 'bossEnding';
      state.dialogueLines = endingLines;
      state.dialogueIndex = 0;
      document.getElementById('dialogue-name').textContent = state.name || '';
      document.getElementById('dialogue-text').textContent = state.dialogueLines[0];
      document.getElementById('dialogue-overlay').classList.add('active');
    } else {
      state.dialogueActive = false;
      returnToTown(false);
    }
  });
  document.getElementById('clear-continue-btn').addEventListener('click', ()=>{
    // hand control back and let the player finish the scenario properly
    document.getElementById('clear-overlay').classList.remove('active');
    recomputeStats();
    state.lastDefeatedBossKey = null;
    state.dialogueActive = false;
    state.dialogueKind = null;
    clearMovementInput(false);
    // some bosses hand straight over to a set piece rather than to free play
    const next = state.pendingAfterDefeat;
    state.pendingAfterDefeat = null;
    if(next === 'towerCollapse') beginTowerCollapse();
    else if(next === 'ghostshipEscape') gsBeginEscape();   // 幽霊船: 昇降口から甲板へ(GHOSTSHIP-REBUILD-002)
    else spawnLog('🪜 先へ進む道が開いた');
  });
  document.getElementById('down-return-btn').addEventListener('click', ()=>{
    document.getElementById('down-overlay').classList.remove('active');
    state.dialogueActive = false;
    returnToTown(true);
  });

  // minLevel は推奨レベル(levelRange)の下限をそのまま採用してある。
  // 以前はlevelRangeが説明文だけで一切強制されておらず、レベル1のまま
  // どのシナリオにも出撃できてしまっていた(「初期レベルでも最高難度を
  // 突破できる」の主因)。序盤の洋館・幽霊船で稼いだ経験値なしには
  // 水路・温室に挑めないようにし、周回して育てる動機を作る
  const SCENARIO_DEFS = [
    // levelRangeは「初回クリアの目安〜★8まで周回し切った時の目安」を表示する。
    // 以前は初回分の狭い範囲しか出しておらず、周回で敵がどこまで強くなるかが
    // 数字に一切反映されていなかった(2026-08-27のレベルバランス調整で修正)。
    // minLevel(初回突入に必要な実レベル)自体は据え置き
    {key:'mansion',    name:'🏚️ 囚われの洋館',   levelRange:'1〜30(★8)',   minLevel:1,  desc:'森の一本道を抜けた先に佇む古い洋館。訪れた者が続けて戻らなくなった。何がいるのかは、誰も言い切れない。', unlocked:true},
    {key:'ghostship',  name:'👻 幽霊船',         levelRange:'6〜40(★8)',  minLevel:6,  desc:'霧の港に打ち上げられた朽ちた帆船。甲板を彷徨う亡霊たちが眠りを妨げる者を待つ。', unlocked:true},
    {key:'waterway',   name:'💧 埠頭の地下水路', levelRange:'18〜65(★8)', minLevel:18, desc:'埠頭の下に張り巡らされた古い水路。闇の中、何かが水音を立てて動いている。', unlocked:true},
    {key:'temple',     name:'🏛️ 古代神殿',       levelRange:'10〜50(★8)', minLevel:10, desc:'跳び、渡り、乗り継いで越えてゆく長い試練の神殿。落ちれば痛い目を見るぞ。', unlocked:true},
    {key:'clocktower', name:'🕰️ 狂いの時計塔', levelRange:'11〜55(★8)', minLevel:11, desc:'街の時を司る塔。毎晩七時十三分で針が止まり、六層すべての仕掛けが動き出す。最上階の天蓋には、使われたことのない脱出装置がひとつ。', unlocked:true},
    {key:'conservatory', name:'🌿 硝子の温室', levelRange:'22〜80(★8)', minLevel:22, desc:'飢饉を絶つ作物を求め国が興した研究施設跡。茨が時計仕掛けのように開閉し、緑の靄が肺を蝕む。奥では、研究員たちを取り込んだ母樹が根を張っている。', unlocked:true},
    /* 宵待ちの村。正式仕様は「忘れられること」(DEC-001)――
       灯りで怪異を引き出す旧実装は WORK 2 で仕様ごと差し替えてある。
       詳細は buildDuskVillage(14-dungeon-duskvillage.js)と
       .ai/reports/DUSKVILLAGE-WORK2〜7-report.md */
    {key:'duskvillage', name:'🏮 宵待ちの村', levelRange:'26〜85(★8)', minLevel:26, desc:'湖のほとりの村。網も舟も干したまま、人だけがいない。忘れられたことが、そのまま形になって残っている。', unlocked:true},
    /* 道 — その先へ(Chapter 1 の最後。ROAD-VISUAL-003 / 004、DEC-025・DEC-032)。宿場から道の果てまで 5 エリア、
       最後に高原の大角。終えて酒場へ戻ると Chapter 1 が閉じる。シナリオの鍵は 'road' のまま、ワールドは 'road2'
       (scenarioWorldKey、14-dungeon-road2.js)。推奨レベルは目安で、解放条件ではない */
    {key:'road',       name:'🌅 道',             levelRange:'20〜',    minLevel:1,  desc:'酒場の隅の席が、朝から空いている。街道のほうへ歩いていくのを見た者がいるという。', unlocked:true},
    {key:'pyramid',    name:'🏜️ 砂漠のピラミッド', levelRange:'16〜20', minLevel:16, desc:'黄金の呪いに満ちた古の墓所。目覚めた王が眠りへの帰還を拒む者を裁く。', unlocked:false},
    {key:'volcano',    name:'🌋 業火の火山',     levelRange:'21〜25', minLevel:21, desc:'絶えず溶岩が滾る山の奥、炎そのものと化した支配者が待つ。', unlocked:false},
  ];

  /* 酒場の主人のところで開く「出撃」。

     Chapter 1(WORK 11)は一本道なので、**選ぶ画面ではない**。出せるのは
     いま進めているシナリオひとつだけ(core/chapter1-progress.js の
     offeredScenarios)で、クリア済みへの再訪も、章の外(神殿・水路・温室)
     への寄り道も出さない。死んで戻ってきたときも同じカードがもう一度出る。
     レベルでは開かない ―― 推奨レベルは目安として表示だけ残す。

     Chapter 1 を終えたら、行き先の代わりに Chapter 2 の入口を出す。
     Chapter 2 の自由な行き先・パーティはまだ実装していないので、
     入口は「ここから先は自由に選べるようになる」ことを示すだけで、
     出撃はできない。 */
  function renderScenarioList(){
    const list = document.getElementById('scenario-list');
    const title = document.querySelector('#scenario-overlay .appraisal-title');
    let html = '';
    const offered = offeredScenarios(state.scenarioClears);
    offered.forEach(key=>{
      const sc = SCENARIO_DEFS.find(d=> d.key === key);
      if(!sc) return;
      html += `<div class="scenario-card" data-card="${sc.key}">
        <div class="scenario-card-title">${sc.name} <span class="sc-next">▶ 次はここ</span></div>
        <div class="scenario-card-desc">${sc.desc}</div>
        ${sc.unlocked
          ? `<button type="button" class="event-btn scenario-sortie-btn" data-scenario="${sc.key}">出撃する</button>`
          : `<div class="scenario-locked-label">🔒 近日追加予定</div>`}
      </div>`;
    });
    if(chapter1Complete(state.scenarioClears)){
      html += `<div class="scenario-card locked scenario-chapter2" data-card="chapter2">
        <div class="scenario-card-title">🧭 この先の旅</div>
        <div class="scenario-card-desc">ここから先は、行き先も、誰と行くかも、自分たちで決められるようになる。</div>
        <div class="scenario-locked-label">🔒 準備中</div>
      </div>`;
    }
    if(title) title.textContent = chapter1Complete(state.scenarioClears) ? '出撃 - この先' : '出撃 - 次の行き先';
    list.innerHTML = html;
    list.querySelectorAll('.scenario-sortie-btn').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const key = btn.dataset.scenario;
        setOverlay('none');
        startScenarioTavernDialogue(key);
      });
    });
  }

  /* =========================================================
     周回制限時間 ―― 初回クリアは無制限のまま、2周目(★2)以降にだけ
     時間の緊張感を足す。改善アイデア「シナリオ毎の制限時間、周回以降で
     タイムが設定されるように」に対応。基準タイムは各ダンジョンの規模・
     レベル帯からの見積もりで、実プレイでの詰まり具合を見て調整する
     前提の仮値(TIME_LIMIT_STAR_SHRINK/TIME_LIMIT_MIN_MULとあわせて)。
  ========================================================= */
  const SCENARIO_TIME_LIMIT_BASE = {   // 秒。★2(初回周回)時点の基準タイム
    mansion: 480, ghostship: 600, temple: 720,
    clocktower: 600, waterway: 720, conservatory: 660,
  };
  const TIME_LIMIT_STAR_SHRINK = 0.08; // ★1つぶんの周回ごとに8%短縮
  const TIME_LIMIT_MIN_MUL = 0.6;      // どれだけ周回を重ねても基準の60%は残す

  // このシナリオが今回タイム制限つきか(初回クリアなら無制限=null)。
  // 実際のシュリンク計算はsrc/core/scenario-timer.jsの純粋関数
  // (tests/unit/scenario-timer.test.jsで単体テスト済み)に委譲している
  function scenarioTimeLimitFor(key){
    if(!isRepeatRun(key)) return null;
    return timeLimitForStars(SCENARIO_TIME_LIMIT_BASE[key], scenarioStars(key),
      {shrinkPerStar:TIME_LIMIT_STAR_SHRINK, minMul:TIME_LIMIT_MIN_MUL});
  }

  function formatTimeLimit(seconds){
    const t = Math.max(0, Math.ceil(seconds));
    const m = Math.floor(t/60), s = t%60;
    return `${m}:${String(s).padStart(2,'0')}`;
  }

  function refreshScenarioTimerHUD(){
    const el = document.getElementById('scenario-timer');
    if(!el) return;
    if(state.scenarioTimeLeft == null){ if(el.style.display !== 'none'){ el.style.display = 'none'; noticeHudChanged(); } return; }
    if(el.style.display !== 'block'){ el.style.display = 'block'; noticeHudChanged(); }   // 上の帯の通知は制限時間の下へ(UI-VISUAL-001)
    el.textContent = `⏱️ ${formatTimeLimit(state.scenarioTimeLeft)}`;
    el.classList.toggle('timer-urgent', state.scenarioTimeLeft <= 30);
  }

  // 毎フレーム呼ばれる(通常プレイ中のみ - 会話/一時停止/カットシーン中は
  // 呼び出し元がそもそも呼ばない。waterwayColdTimerと違い、こちらは
  // ダンジョン滞在中ずっと動く常設のHUDカウントダウン)
  let timeLimitWarned60 = false, timeLimitWarned10 = false;
  function updateScenarioTimer(dt){
    if(state.scenarioTimeLeft == null) return;
    state.scenarioTimeLeft = Math.max(0, state.scenarioTimeLeft - dt);
    refreshScenarioTimerHUD();
    if(!timeLimitWarned60 && state.scenarioTimeLeft <= 60){
      timeLimitWarned60 = true;
      spawnToast('⏱️ 残り1分!');
    }
    if(!timeLimitWarned10 && state.scenarioTimeLeft <= 10){
      timeLimitWarned10 = true;
      spawnToast('⏱️ 残り10秒!');
    }
    if(state.scenarioTimeLeft <= 0){
      clearScenarioTimer();
      // ボスを既に倒している(=このシナリオの主目的は達成済み)なら、
      // タイムアップは単に探索を切り上げて帰るだけの通常帰還にする。
      // 中途撤退ボーナス(70%レート)は「まだ進行中に自分の意思で
      // 諦める」ときの救済であって、既にクリア報酬を受け取った後まで
      // それに差し替えると、実質的な目減りに感じられてしまうため
      const bossDown = enemies.some(en=> en.isBoss && en.dead);
      if(bossDown){
        spawnToast('⏱️ 制限時間切れ - 酒場へ戻る');
        returnToTown(false);
      } else {
        spawnToast('⏱️ 制限時間切れ - 撤退する');
        performRetreat();
      }
    }
  }

  // ダンジョンを抜けるあらゆる経路(クリア・撤退・全滅・タイムアップ)の
  // どこからでも呼んでよい後始末。次のシナリオへ引き継がない
  function clearScenarioTimer(){
    state.scenarioTimeLimit = null;
    state.scenarioTimeLeft = null;
    timeLimitWarned60 = false;
    timeLimitWarned10 = false;
    refreshScenarioTimerHUD();
  }

  function launchScenario(key){
    fadeTransition(()=> launchScenarioNow(key));
  }

  function launchScenarioNow(key){
    if(guestCompanion) guestCompanion.waitAt = null;   // 前のシナリオの合流待ちを持ち越さない(WORK 12.1)
    // set before buildWorld: enemy construction reads the star rating from here
    state.scenarioKey = key;
    routeReset();    // scenarioKey を見てグラフを引くので、必ずこの順で
    buildWorld(scenarioWorldKey(key)); // tears down the tavern (or previous world) and builds this one fresh(道は 'road2' のワールド)
    state.sortied = true;
    state.sortieKills = 0;   // 中途撤退ボーナスの計算に使う(このダンジョンでの撃破数)
    timeLimitWarned60 = false; timeLimitWarned10 = false;
    state.scenarioTimeLimit = scenarioTimeLimitFor(key);
    state.scenarioTimeLeft = state.scenarioTimeLimit;
    refreshScenarioTimerHUD();
    if(key==='mansion'){
      state.pos.copy(MANSION_ENTRY);
      state.camYaw = Math.PI*0.25; // northeast
      state.vel.set(0,0,0);
      repositionAlliesToPlayer();
      camera.position.copy(state.pos).add(getCamOffset());
    } else if(key==='ghostship' && gsActive){
      /* 第一章の本編(GHOSTSHIP-REBUILD-002)。係留した小舟の脇から。カメラは船の奥(北)を見る */
      state.pos.set(GS_ENTRY.x, 0, GS_ENTRY.z);
      state.facing = GS_ENTRY.face;
      state.camYaw = Math.PI;
      state.vel.set(0,0,0);
      repositionAlliesToPlayer();
      camera.position.copy(state.pos).add(getCamOffset());
    } else if(key==='ghostship'){
      state.pos.copy(GHOST_SHIP_ENTRY);
      state.camYaw = Math.PI*0.25; // northeast
      state.vel.set(0,0,0);
      repositionAlliesToPlayer();
      camera.position.copy(state.pos).add(getCamOffset());
    } else if(key==='temple'){
      state.pos.copy(TEMPLE_ENTRY);
      state.camYaw = Math.PI;      // facing into the temple (north)
      state.vel.set(0,0,0);
      repositionAlliesToPlayer();
      camera.position.copy(state.pos).add(getCamOffset());
    } else if(key==='clocktower'){
      state.pos.copy(TOWER_ENTRY);
      state.camYaw = 0;
      state.vel.set(0,0,0);
      repositionAlliesToPlayer();
      camera.position.copy(state.pos).add(getCamOffset());
    } else if(key==='conservatory'){
      state.pos.copy(CONSERVATORY_ENTRY);
      state.camYaw = 0;            // facing north, up the length of the glasshouse
      state.vel.set(0,0,0);
      repositionAlliesToPlayer();
      camera.position.copy(state.pos).add(getCamOffset());
    } else if(key==='waterway'){
      state.pos.copy(WATERWAY_PIER_ENTRY);
      state.vel.set(0,0,0);
      state.camYaw = Math.PI*0.25; // northeast, per fixed per-scenario camera directions
      repositionAlliesToPlayer();
      camera.position.copy(state.pos).add(getCamOffset());
      state.waterwayColdTimerT = 5;
      state.waterwayColdTimerFired = false;
    } else if(key==='road'){
      state.pos.copy(road2StartPos());   // 到達したエリアの野営地から(DEC-025 E-3)。まだなら入口
      state.camYaw = Math.PI;   // 北(道の先)を向いて出る
      state.vel.set(0,0,0);
      road2EnterCast();         // 加入の復元(到達 4 以上)・テストモードの既定の支援(R3-4 / R3-N-FIX-01)
      repositionAlliesToPlayer();
      camera.position.copy(state.pos).add(getCamOffset());
    } else if(key==='duskvillage'){
      state.pos.copy(DUSKVILLAGE_ENTRY);
      state.camYaw = Math.PI;   // facing north, up the boardwalk into the village
      state.vel.set(0,0,0);
      /* 剣士は村に着く直前(木橋の袂)で待っていて、そこから同行する(WORK 12.1)。
         森の道は魔法使いがひとりで歩く */
      if(guestCompanion) placeDuskGuestAtBridge();
      repositionAlliesToPlayer();
      camera.position.copy(state.pos).add(getCamOffset());
    }
  }

  document.getElementById('scenario-close-btn').addEventListener('click', ()=> setOverlay('none'));

  document.getElementById('interact-btn').addEventListener('click', interact);
  // 処刑プロンプト(Phase 4)。スマートフォンでも決められるように、
  // 表示そのものをタップできるボタンにしてある(資料8章)
  {
    const execEl = document.getElementById('execute-prompt');
    if(execEl) execEl.addEventListener('click', ()=>{ tryExecution(); });
  }
  document.getElementById('loot-potion-btn').addEventListener('pointerdown', e=>{ e.preventDefault(); usePotion(); });
  document.getElementById('loot-mppotion-btn').addEventListener('pointerdown', e=>{ e.preventDefault(); useMpPotion(); });

  /* =========================================================
     STATS RECOMPUTE (base + dice allocation + equipment + skills)
  ========================================================= */
  function recomputeStats(){
    /* 影の旅人(WORK 11)は職業ではなく、戦闘の骨格だけ既存の職から借りる
       (CLASSES.wanderer.kit)。借りた職の値の上へ自前の名前・色・基礎
       ステータス・必殺技を重ね、key だけは借りた職のまま ―― 上位職(#9)が
       key を変えないのと同じ理由で、基礎職キーに紐づく既存の仕組み
       (WEAPON_TYPES/STANCE/CLIPS/リグ)をそのまま動かすため。
       4職は own.kit が無いので、今までどおり CLASSES[selectedClass] そのもの */
    const own = CLASSES[selectedClass];
    const kitKey = kitKeyFor(selectedClass);
    const base = own.kit ? Object.assign({}, CLASSES[kitKey], own, {key: kitKey, charKey: selectedClass}) : own;
    let gearAtk = 0, gearHp = 0, gearSpdMul = 0;
    ['weapon','upper','lower'].forEach(sl=>{
      const it = state.equipped && state.equipped[sl];
      if(it){ gearAtk += it.atkBonus||0; gearHp += it.hpBonus||0; gearSpdMul += it.spdBonus||0; }
    });
    // 2武器切り替え: サブ武器が有効なら、射程・角度・cleave・攻撃間隔・
    // 体幹倍率・間合い種別(近接/遠隔)をサブ武器の値で上書きする。
    // atk はクラス基礎値に武器種ごとの倍率(atkMul)を掛けるだけで、
    // レベル・装備・スキルによる加算はそのまま両武器で共有する
    const weaponDef = weaponDefFor(kitKey, state.usingAltWeapon);
    const weaponOverrides = state.usingAltWeapon ? {
      meleeRange: weaponDef.meleeRange, meleeAngle: weaponDef.meleeAngle,
      cleave: !!weaponDef.cleave, atkCooldown: weaponDef.atkCooldown,
      staggerMul: weaponDef.staggerMul, range: weaponDef.range || base.range,
    } : {};
    const atkMul = (state.usingAltWeapon ? (weaponDef.atkMul||1) : 1) * (1 + sphereValue('atkMul'));   // スフィア「攻撃の心得」
    const hpAbilityMul = 1 + bossAbilityValue('maxHpMul');   // ボス能力「百年花の芯」
    // 基礎ステータス制(#28): 職業基礎値+ダイス配分+レベル成長を6項目分
    // 合算してから、HP/MP/攻撃力をそれぞれの式で導出する。
    // 上位ジョブ(#9)に転身済みなら、そのstatBonusも同じ列で合算する
    const upperJob = upperJobFor(selectedClass);
    /* Chapter 1 の本編では、レベル成長・振り分け・パッシブ・武具強化・
       上位職を数えない(WORK 12.1)。ステータスは「クラスの基礎値＋装備」だけ。
       古いセーブに残っている値も、本編では効かせない(消しはしない) */
    const legacy = legacyGrowth();
    const growth = legacy ? state.levelGrowth : zeroAlloc();
    const alloc  = legacy ? allocPoints : zeroAlloc();
    const passive = legacy ? state.skills : {atkUp:0, hpUp:0, ultUp:0};
    const forged = legacy ? state.equipLevel : 0;
    const jobActive = legacy && !!(state.job && upperJob && upperJob.key === state.job);
    const jobBonus = jobActive ? upperJob.statBonus : null;
    // 必殺技: 上位職に転身済みならJOB_ULT_BY_JOB(職業専用の強化必殺技)が
    // 常に最優先。転身前はスフィア盤の新規選択肢(alt)、どちらも無ければ
    // 基礎職の必殺技のまま。未解放ならaltを選んでいても強制的にdefaultへ
    // 戻す(セーブデータ改変や解放前の選択残りに対する安全策)
    const ultTier = (jobActive && JOB_ULT_BY_JOB[state.job])
      ? JOB_ULT_BY_JOB[state.job]
      : (state.ultChoice==='alt' && ultAltAvailable() && ULT_ALT_BY_CLASS[selectedClass])
        ? ULT_ALT_BY_CLASS[selectedClass] : base.ult;
    /* サブ武器を装備している間だけ、その武器専用の型を被せる
       (WEAPON_ULT_BY_KEY の冒頭コメント参照)。メイン武器では従来どおり
       段の必殺技がそのまま出るので、既存の見た目・挙動は一切変わらない。
       recomputeStats() は equipItem/unequipSlot からも呼ばれるので、
       武器を持ち替えた瞬間に必殺技も入れ替わる */
    const equippedWeaponKey = weaponDefFor(kitKey, state.usingAltWeapon).key;
    const weaponUlt = state.usingAltWeapon ? WEAPON_ULT_BY_KEY[equippedWeaponKey] : null;
    const ultBase = weaponUlt ? applyWeaponUlt(ultTier, weaponUlt) : ultTier;
    const merged = jobBonus
      ? mergeStatPoints(mergeStatPoints(mergeStatPoints(base, alloc), growth), jobBonus)
      : mergeStatPoints(mergeStatPoints(base, alloc), growth);
    let hp = Math.round((STAT_COEF.hpBase + merged.vit*STAT_COEF.hpPerVit + passive.hpUp*15 + gearHp) * hpAbilityMul);
    let mp = Math.round(STAT_COEF.mpBase + (merged.mag+merged.mnd)*STAT_COEF.mpPerMagMnd);
    const atkBase = affinityStatValue(kitKey, merged) * STAT_COEF.atkCoef;
    let atk = Math.round((atkBase + passive.atkUp*2 + forged*4 + gearAtk) * atkMul);
    // 上位ジョブの役割特化倍率(JOB_PASSIVE, 01-character-creation.js)
    if(jobActive){
      const jp = JOB_PASSIVE[state.job];
      if(jp){
        if(jp.hpMul) hp = Math.round(hp * (1+jp.hpMul));
        if(jp.mpMul) mp = Math.round(mp * (1+jp.mpMul));
        if(jp.atkMul) atk = Math.round(atk * (1+jp.atkMul));
      }
    }
    /* テスト用の強さ(TEST-MODE-CURRENT-001、Arena の 💪)。テストモードの間だけ、最大 HP と攻撃力に
       倍率を掛ける。成長の仕組み(レベル・振り分け)とは別物で、本編では state.testMode が偽なので何もしない */
    ({hp, atk} = applyTestStatScale({hp, atk}, state.testStatScale, state.testMode));
    // 移動速度: 職業固定値(base.spd)を基準に、レベルに応じてごく緩やかに
    // 収束しながら上昇し(Lv25で約+6%、上限+10%)、装備補正を加えても
    // 合計で+25%までしか上がらない(修正案2: 「移動速度は上げ過ぎると
    // 世界観崩壊」への対応。ステータスに際限なく比例させない)
    const spdLevelMul = legacy ? 1 + 0.10*(1 - Math.exp(-state.level/25)) : 1;
    const spdTotalMul = Math.min(1.25, spdLevelMul + gearSpdMul);
    const cdef = Object.assign({}, base, weaponOverrides, {
      hp, mp, atk,
      spd: +(base.spd * spdTotalMul).toFixed(2),
      baseSpd: base.spd,   // 回避ダッシュ距離用。レベル/装備の速度上昇を乗せない基準値
      ult: Object.assign({}, ultBase, { mult: +(ultBase.mult * (1 + passive.ultUp*0.1) * (1 + (legacy ? sphereValue('ultDmgSphereMul') : 0))).toFixed(2) }),   // スフィア「絶対の一撃」
      // 上位ジョブ(#9)転身済みなら表示名/アイコンだけ差し替える。key(warrior等)は
      // 変えない ―― WEAPON_TYPES/STANCE/CLIPS等、基礎職キーに紐づく既存システムは
      // そのまま動かす必要があるため
      name: jobActive ? upperJob.name : base.name,
      icon: jobActive ? upperJob.icon : base.icon,
    });
    const hpRatio = state.maxHp>0 ? state.hp/state.maxHp : 1;
    const mpRatio = state.maxMp>0 ? state.mp/state.maxMp : 1;
    state.classDef = cdef;
    state.maxHp = cdef.hp; state.hp = Math.max(1, Math.round(cdef.hp*hpRatio));
    state.maxMp = cdef.mp; state.mp = Math.round(cdef.mp*mpRatio);
    const portraitIcon = document.getElementById('hud-portrait-icon');
    if(portraitIcon) portraitIcon.textContent = cdef.icon;
    refreshHudName();
    const mpLabel = document.getElementById('mp-label');
    if(mpLabel) mpLabel.textContent = cdef.resourceLabel || 'MP';
    const btnUltIcon = document.getElementById('btn-ult-icon');
    if(btnUltIcon) btnUltIcon.textContent = cdef.ult.icon;
    updateSkillButtonIcon();
    const btnSkill2Icon = document.getElementById('btn-skill2-icon');
    const skill2Def = activeSkill2Def(rigKeyOf(cdef));
    if(btnSkill2Icon && skill2Def) setGlyphOrText(btnSkill2Icon, currentSwordsmanGlyphIds().skill2, skill2Def.icon);
    updateUltHUD();
  }

  /* HUD の見出し(WORK 12.1)。主人公と支援AI ―― レベルは出さない。
     テストモード(開発用)だけは、確認のためにレベルを添える */
  function refreshHudName(){
    const el = document.getElementById('hud-name');
    if(!el || !state.classDef) return;
    const guest = state.guestClassKey && CLASSES[state.guestClassKey];
    const label = hudLabel(state.classDef.name, guest ? guest.name : null);
    el.textContent = legacyGrowth() ? `${label} Lv.${state.level}` : label;
  }

  // xpToNextForLevel は core/test-debug.js(経験値の計算と同じ場所。TEST-MODE-CURRENT-002)

  function grantXP(amount){
    /* Chapter 1 の本編には経験値もレベルアップも無い(WORK 12.1)。テストモードの第一章ルールも同じ
       (TEST-MODE-CURRENT-002)。計算は core/test-debug.js applyXpGain が持ち、旧成長でない時は何も変えない */
    const legacy = legacyGrowth();
    if(!legacy) return;
    const gain = applyXpGain({xp: state.xp, level: state.level, xpToNext: state.xpToNext}, amount, legacy);
    state.xp = gain.xp;
    state.xpToNext = gain.xpToNext;
    let leveled = false;
    for(let i = 0; i < gain.levelsGained; i++){
      state.level++;
      sfx('levelUp');
      diceTotal += 1; // free stat points banked, spend them at the appraisal - less than before, since auto-growth now covers more
      state.spherePoints = (state.spherePoints||0) + 1;   // 奥義の環: レベルアップごとに1点
      // 基礎ステータス制(#28): 職業ごとの基礎配分に「比例」した分だけ
      // 毎レベル伸びる。フラット加算だと魔力/精神力に触れない職業まで
      // MPが際限なく伸びてしまう等、職業の得意分野が薄れるのを避けるため
      const base = CLASSES[selectedClass];
      STAT_KEYS.forEach(k=>{
        state.levelGrowth[k] = +(state.levelGrowth[k] + base[k]*STAT_GROWTH_RATE).toFixed(3);
      });
      leveled = true;
    }
    if(leveled){
      recomputeStats();
      spawnLevelUpPopup();
      checkJobPromotion(currentWorldKey==='tavern');
    }
  }

  /* 上位ジョブ(#9 / Phase B、酒場イベント化: Phase F): レベル50到達で
     1回だけ発動する転身。資料の「基本職→上位職」は1対1対応なので
     選択肢UIは不要だが、以前はダンジョンの最中でも問答無用でトースト
     一枚だけ出して即転身しており、「上位職のイベントが無い」という
     不満につながっていた。酒場の主人との掛け合い(dialogue-overlay)を
     挟む演出イベントに変更し、酒場にいない時は何もしない ――
     inTavern=falseで呼ばれた場合は条件を満たしていても発動を見送り、
     次に酒場へ戻った瞬間(WORLD_DEFS.tavern.build、buildTavern()の直後)
     に同じこの関数がinTavern=trueで再度呼ばれ、そこで初めて発火する。
     buildWorld()はdef.build()の完了後にcurrentWorldKeyを書き換えるため、
     酒場構築中のその時点ではcurrentWorldKeyがまだ'tavern'になっておらず
     判定に使えない ―― そのため呼び出し側に「今まさに酒場にいるか」を
     明示的に渡してもらう形にしてある */
  function checkJobPromotion(inTavern){
    if(!legacyGrowth()) return;   // Chapter 1 の本編では転身しない(WORK 12.1)
    if(state.job) return;   // 転身済み
    const uj = upperJobFor(selectedClass);
    if(!uj || state.level < uj.unlockLv) return;
    if(!inTavern) return;   // 酒場に戻った時に改めて呼ばれるので、ここでは何もしない
    startJobPromotionDialogue(uj);
  }

  // 転身する上位職ごとの、酒場の主人と主人公の短い掛け合い。最後の一文だけ
  // 主人公自身の呟きにして(state.name)、資料の「他愛のない会話」に寄せた
  const JOB_PROMOTION_DIALOGUE = {
    battleKnight: ()=>[
      {name:'酒場の主人', text:'……お前さん、この頃ずいぶん面構えが変わったな。'},
      {name:'酒場の主人', text:'そろそろ潮時か。奥に仕舞ってあった得物を出してこよう。'},
      {name: state.name || 'あなた', text:'これは……'},
      {name:'酒場の主人', text:'先代の誰かが置いていったものだ。今のお前になら、ちょうど良いだろう。'},
      {name:'酒場の主人', text:'――『戦騎士』。守るための剣を、その手で掲げてみせろ。'},
    ],
    berserker: ()=>[
      {name:'酒場の主人', text:'盗賊風情が、いつの間にそんな目つきになった。'},
      {name:'酒場の主人', text:'防具なんぞ脱ぎ捨てちまえ。お前の身のこなしなら、その方が速い。'},
      {name: state.name || 'あなた', text:'……ああ、その通りだ。'},
      {name:'酒場の主人', text:'双つの得物を持ってみろ。もう盗賊なんぞと呼ばせやしない。'},
      {name:'酒場の主人', text:'――『バーサーカー』。狂うほどに速く、狂うほどに強くなれ。'},
    ],
    archmage: ()=>[
      {name:'酒場の主人', text:'杖の先が、前より熱を持ってるな。'},
      {name:'酒場の主人', text:'そろそろ、人間の器じゃ収まらなくなってきたか。'},
      {name: state.name || 'あなた', text:'……自分でも、少し怖くなる時がある。'},
      {name:'酒場の主人', text:'怖がるな。それは魔法そのものに近づいてる証だ。'},
      {name:'酒場の主人', text:'――『魔導士』。人であることに、しがみつく必要はもうない。'},
    ],
    hawkEye: ()=>[
      {name:'酒場の主人', text:'お前の目、俺には見えん場所まで見えてるんじゃないか。'},
      {name:'酒場の主人', text:'弓が窮屈になってきた頃だろう。'},
      {name: state.name || 'あなた', text:'……最近、狙う前に当たる場所が分かるようになった。'},
      {name:'酒場の主人', text:'なら、もう一段研ぎ澄ませ。鷹を連れて帰るといい。'},
      {name:'酒場の主人', text:'――『鷹の目』。お前が見た場所に、もう外れはない。'},
    ],
  };
  function startJobPromotionDialogue(uj){
    sfx('bossWake');
    state.dialogueActive = true;
    state.dialogueBoss = null;
    state.dialogueKind = 'jobPromotion';
    state.pendingJobPromotionKey = uj.key;
    preloadJobLook(selectedClass, uj.key);   // 掛け合いの間に新しい姿を読む
    state.dialogueIndex = 0;
    const factory = JOB_PROMOTION_DIALOGUE[uj.key];
    state.dialogueLines = factory ? factory() : [{name:'酒場の主人', text:uj.flavor}];
    document.getElementById('dialogue-name').textContent = '酒場の主人';
    renderDialogueLine(state.dialogueLines[0]);
    document.getElementById('dialogue-overlay').classList.add('active');
  }
  // 掛け合いの最後まで送り終えた瞬間(advanceDialogue参照)に呼ばれ、
  // ここで初めてstate.jobを実際に書き換える ―― 台詞を読ませてから
  // 効果を反映するので、トーストだけだった頃より転身の重みが出る
  /* 主人公の体を今の職・今の見た目の決まりで組み直す(位置と向きはそのまま。交代の時と同じ手順) */
  function rebuildPlayerBody(){
    const old = player, oldParts = playerMixerParts, alt = state.usingAltWeapon;
    detachCostume(old); scene.remove(old);
    playerMixerParts = {};
    state.usingAltWeapon = false;   // 腕の基準は主武器の構えから作る(resetArmBasesFromStance の約束)
    player = buildPlayer(state.classDef, selectedGender);
    player.position.copy(old.position); player.rotation.y = old.rotation.y;
    if(alt){ state.usingAltWeapon = true; swapPlayerWeaponVisual(); }
    disposePlayerPartTree(old, oldParts);
    Object.values(oldParts.roleMats || {}).forEach(m => m && m.dispose && m.dispose());
  }
  function applyPendingJobPromotion(){
    const key = state.pendingJobPromotionKey;
    state.pendingJobPromotionKey = null;
    const uj = upperJobFor(selectedClass);
    if(!uj || uj.key !== key || state.job) return;   // 念のための二重発火防止
    state.job = uj.key;
    recomputeStats();
    // 新しい姿(REVIEW_NEXT)は基礎職だけ。体の寸法も違うので、転身したら上位職の体で組み直す(交代の時と同じ手順)
    const rc = player && player.userData.costume;
    if(rc && rc.next) rebuildPlayerBody();
    // 武器の見た目そのもの(戦騎士の細身の長剣・バーサーカーの両手斧・
    // 鷹の目の大弓、#39系)はbuildWeaponMesh()内でstate.jobを見て分岐
    // させているため、転身の瞬間にstate.jobを書き換えただけでは反映
    // されない(既存のweaponメッシュは転身前に作られたまま)。
    // applyJobPromotionVisual()が上位職の装飾を足す前に、武器メッシュ
    // 自体をここで作り直す
    swapPlayerWeaponVisual();
    // CHARACTER-POSE-001 P3R: 腕の基準(armLBase 等)は組み立ての時の構えから作るので、転身で構えが
    // 変わる職(剣士・盗賊 → STANCE_UPPER)は作り直す。歩きの腕の基準・上位職の振りの誇張の中心が
    // 基本職の新しい構えのまま残らないようにする
    resetArmBasesFromStance();
    applyJobPromotionVisual();
    spawnToast(`✨ ${uj.name}へ転身した! ――${uj.flavor}`, null, 'system');
    sfx('levelUp');
  }

  function spawnLevelUpPopup(){
    const vec = state.pos.clone(); vec.y += 2.4;
    vec.project(camera);
    const x = (vec.x*0.5+0.5)*gameView().w;
    const y = (-vec.y*0.5+0.5)*gameView().h;
    const el = document.createElement('div');
    el.className = 'item-pop';
    el.style.left = x+'px'; el.style.top = y+'px';
    el.style.color = '#ffd580';
    el.style.fontSize = '18px';
    el.textContent = `⭐ Lv.${state.level} に上がった!`;
    document.getElementById('hud').appendChild(el);
    setTimeout(()=>el.remove(), 1400);
    flashScreen();
  }

  /* =========================================================
     APPRAISAL (鑑定所): equipment upgrade, stat respec, skills
  ========================================================= */
  const EQUIP_COSTS = [
    {gold:20, shard:2}, {gold:40, shard:4}, {gold:70, shard:6}, {gold:110, shard:9}, {gold:160, shard:13}
  ];
  /* =========================================================
     ABILITY RANKS
     Each of the three active abilities can be raised three times. A rank
     shortens the cooldown and widens the effect as well as raising damage,
     so a ranked skill feels different rather than merely bigger.
  ========================================================= */
  const MAX_RANK = 3;
  const RANK_GEM_COST = [4, 7, 11];
  const ABILITY_DEFS = [
    {key:'skill',  label:'スキル',   icon:'✨',
     note:'威力 +18% / 再使用 -12% / 効果範囲 +10%'},
    {key:'skill2', label:'スキル2',  icon:'✴️',
     note:'威力 +18% / 再使用 -12% / 効果範囲 +10%'},
    {key:'ult',    label:'必殺技',   icon:'💥',
     note:'威力 +22% / 範囲 +12%'},
  ];
  const rankOf   = k => (state.ranks && state.ranks[k]) || 0;
  // 効果に使うランク。第一章(本編)では旧セーブのランクを効かせない(画面の表示・購入はrankOf)
  const rankEffect = k => legacyGrowth() ? rankOf(k) : 0;
  const rankDmg  = k => 1 + rankEffect(k) * (k==='ult' ? 0.22 : 0.18);
  const rankArea = k => 1 + rankEffect(k) * (k==='ult' ? 0.12 : 0.10);
  const rankCD   = k => 1 - rankEffect(k) * 0.12;

  function canRankUp(key){
    if(rankOf(key) >= MAX_RANK) return false;
    if(state.freeRanks > 0) return true;
    return state.inventory.gem >= RANK_GEM_COST[rankOf(key)];
  }
  function payForRank(key){
    if(state.freeRanks > 0){ state.freeRanks--; return '習得の証'; }
    state.inventory.gem -= RANK_GEM_COST[rankOf(key)];
    return '💎' + RANK_GEM_COST[rankOf(key)];
  }
  function rankUpAbility(key){
    if(!canRankUp(key)) return false;
    const paid = payForRank(key);
    state.ranks[key]++;
    const def = ABILITY_DEFS.find(a=>a.key===key);
    playRankUpFlourish(def, state.ranks[key]);
    spawnLog(def.icon + ' ' + def.label + ' が ランク' + state.ranks[key] + ' に!(' + paid + ')');
    recomputeStats();
    return true;
  }

  // a short piece of theatre so a rank-up lands as an event, not a menu tick
  function playRankUpFlourish(def, rank){
    sfx('levelUp');
    addShake(0.14);
    if(player){
      const pos = player.position.clone(); pos.y += 1.0;
      spawnUltimateVFX(pos, {radius:3.2 + rank*0.5, vfxColor:0xffd27a});
      spawnHitSpark(pos, 0xffd27a, 1.6);
    }
  }

  /* =========================================================
     必殺ゲージ ―― 戦闘performanceで貯まる(旧: 時間経過だけのultCD)
     「わざと攻撃を受けてゲージを貯める」を最適解にしないよう、被弾での
     増加量は他の獲得源よりはっきり小さくしてある(スタミナ_必殺ゲージ
     設計書.md 2.2 節を参照)。怯み・ダウンシステムとも接続していて、
     体幹を崩すこと自体がゲージ加速の報酬になる。
  ========================================================= */
  const ULT_GAUGE_MAX = 100;
  function ultReady(){ return state.ultGauge >= ULT_GAUGE_MAX && (state.ultLockT||0) <= 0; }
  function addUltGauge(amount){
    if(state.ultGauge >= ULT_GAUGE_MAX) return;
    const before = state.ultGauge;
    const mul = 1 + bossAbilityValue('ultGaugeMul') + sphereValue('ultGaugeSphereMul');   // ボス能力「時喰らいの均衡」+ スフィア「必殺の胎動」
    state.ultGauge = Math.min(ULT_GAUGE_MAX, state.ultGauge + amount*mul);
    if(before < ULT_GAUGE_MAX && state.ultGauge >= ULT_GAUGE_MAX){
      sfx('levelUp');
      spawnToast('💥 必殺技が使用可能に!');
    }
  }

  /* =========================================================
     スタミナ ―― 回避・ジャンプを統一する資源(改善アイデア.md 6番)。
     MPと違い装備やレベルで伸びない固定100。「操作の上手さ」を測る
     資源という役割分担のため、クラス別の回復倍率も設けていない。
     使った瞬間から STAMINA_REGEN_DELAY 秒は回復が止まり、それ以降は
     毎秒 STAMINA_REGEN_RATE ずつ回復する。
  ========================================================= */
  const STAMINA_COST = { dodge: 22, jump: 18, parry: 0 };  // parryは将来の拡張枠(未実装)
  const STAMINA_REGEN_DELAY = 0.5;
  const STAMINA_REGEN_RATE = 28;
  /* 以前はここに CHARGE_STAMINA_DRAIN_RATE(攻撃ボタン長押しの溜め中、
     毎秒スタミナを削る)があった。STEP 3-A.2 で通常攻撃の溜め自体が
     無くなり、唯一の参照元(updateHoldInputs)ごと消えたので削除した。
     通常攻撃そのものは元からスタミナを消費しない(STAMINA_COST に
     attack の項が無い)ので、そちらの仕様は変わっていない。 */
  // スフィア「俊敏の心得」でスタミナ消費が下がる(下限は基礎コストの40%)
  function effectiveStaminaCost(kind){
    const base = STAMINA_COST[kind]||0;
    const mul = Math.max(0.4, 1 + sphereValue('staminaCostMul'));
    return Math.round(base * mul);
  }
  function hasStamina(kind){ return state.stamina >= effectiveStaminaCost(kind); }
  function spendStamina(kind){
    state.stamina = Math.max(0, state.stamina - effectiveStaminaCost(kind));
    state.staminaRegenDelayT = STAMINA_REGEN_DELAY;
  }
  function updateStamina(dt){
    if(state.staminaRegenDelayT > 0){
      state.staminaRegenDelayT = Math.max(0, state.staminaRegenDelayT - dt);
      return;
    }
    if(state.stamina < state.maxStamina){
      state.stamina = Math.min(state.maxStamina, state.stamina + STAMINA_REGEN_RATE*dt);
    }
  }

  /* First clear of a scenario hands out a free rank. This is the reward for
     going somewhere new, and it fires once per scenario per run. */
  function grantFirstClearRank(scenarioKey){
    // 「習得の証」はパッシブ(能力の強化)用。Chapter 1 の本編にはパッシブが無い(WORK 12.1)
    if(!legacyGrowth()) return false;
    if(!scenarioKey || state.clearedScenarios[scenarioKey]) return false;
    state.clearedScenarios[scenarioKey] = true;
    state.freeRanks++;
    return true;
  }

  const SKILL_DEFS = [
    {key:'atkUp', name:'闘気錬成',   desc:'攻撃力 +2 / Lv',        costs:[3,5,8],  max:3},
    {key:'hpUp',  name:'剛健の心得', desc:'HP +15 / Lv',           costs:[3,5,8],  max:3},
    {key:'ultUp', name:'必殺の奥義', desc:'必殺技威力 +10% / Lv',  costs:[4,6,10], max:3},
    {key:'companion', name:'仲間を雇う', desc:'冒険を手伝う仲間が同行するようになる', costs:[25], max:1},
    {key:'chargeUp', name:'技の錬磨', desc:'スキルの威力 +15% / Lv', costs:[5,8,12], max:3},   // keyはセーブ互換のため据え置き(効果は元から全variant共通)
  ];

  // 武器スキルのバリアント: 鑑定所でいつでも付け替えられる。それぞれが
  // 固有の当たり判定 AND 固有の移動演出を持つので、「同じ振りの数値違い」
  // ではなく別の技として読める。
  // 'dash' は STEP 3-A.2 までは攻撃ボタン長押し専用の溜め技だったが、
  // 現在は他のバリアントと同じ「スキルボタンで撃つ技」になっている
  // (定義そのものは当時から一切変えていない)。
  const CHARGE_VARIANTS_BY_CLASS = {
    warrior: {
      dash: {
        key:'dash', name:'ダッシュ斬り', icon:'⚡', desc:'前方へ踏み込みながら斬りつける',
        baseMult:1.1, maxMult:2.4, mode:'line', length:5, width:1.6, vfxColor:0xff8844,
        movement:'dash', dist:3.2, duration:0.3
      },
      retreat: {
        key:'retreat', name:'切り下がり', icon:'⬇️', desc:'強打を叩き込み、素早く後方へ引く',
        baseMult:1.6, maxMult:3.2, mode:'single', vfxColor:0x66aaff,
        movement:'retreat', dist:1.8, duration:0.28
      },
      spin: {
        key:'spin', name:'回転斬り', icon:'🌀', desc:'その場で一回転し、周囲を薙ぎ払う',
        baseMult:0.85, maxMult:1.8, mode:'aoe', radius:4.2, vfxColor:0x44ddaa,
        movement:'spin', duration:0.4
      },
      barrier: {
        key:'barrier', name:'剛絶の盾', icon:'🛡️', desc:'大剣を構えてバリアを展開する。命中を受けると弾き、HPを少し吸収する(発動中は無敵)',
        mode:'barrier', vfxColor:0x66aaff, duration:0.5, healFrac:0.12
      },
      // 新スキル(スフィア盤「轟斬の会得」で解放)
      cleave: {
        key:'cleave', name:'轟斬', icon:'👹', desc:'大剣を大きく振り抜き、周囲の敵をまとめて薙ぎ払う(スフィア盤で解放)',
        baseMult:1.3, maxMult:2.6, mode:'aoe', radius:5.0, vfxColor:0xff5a3a, unlockKey:'skill1Alt'
      },
      // 上位職専用スキル(転身と同時に習得。轟斬をさらに上回る範囲と威力)
      smite: {
        key:'smite', name:'覇道の一薙ぎ', icon:'👑', desc:'戦騎士に転身した証。轟斬をさらに上回る範囲と威力の大薙ぎ(転身で習得)',
        baseMult:1.7, maxMult:3.4, mode:'aoe', radius:5.8, vfxColor:0xffcf6a, unlockKey:'job'
      }
    },
    rogue: {
      dash: {
        key:'dash', name:'疾風連撃', icon:'💨', desc:'高速で踏み込み、鋭く斬りつける',
        baseMult:0.95, maxMult:2.1, mode:'line', length:5.5, width:1.4, vfxColor:0x63c98a,
        movement:'dash', dist:4.4, duration:0.2
      },
      retreat: {
        key:'retreat', name:'影退きの一閃', icon:'👤', desc:'一撃を叩き込み、瞬時に飛び退く',
        baseMult:1.5, maxMult:2.9, mode:'single', vfxColor:0xc9a24b,
        movement:'retreat', dist:3.0, duration:0.18
      },
      spin: {
        key:'spin', name:'双刃旋風', icon:'🗡️', desc:'高速回転で周囲を斬り刻む',
        baseMult:0.7, maxMult:1.6, mode:'aoe', radius:3.4, vfxColor:0x9ad66a,
        movement:'spin', duration:0.28
      },
      barrier: {
        key:'barrier', name:'影の受け流し', icon:'🌑', desc:'両の短刀を交差させて構える。命中を受けると弾き、HPを少し吸収する(発動中は無敵)',
        mode:'barrier', vfxColor:0x9ad66a, duration:0.5, healFrac:0.12
      },
      // 新スキル(スフィア盤「毒霧の会得」で解放): 命中させた敵に毒を
      // 塗りつける。既存の火傷DoT(en.burnT/burnDmg、かいじんの杖と同じ
      // 経路)をそのまま流用しているので、敵側の新しい仕組みは増やしていない
      poison: {
        key:'poison', name:'毒霧', icon:'☠️', desc:'眼前に毒霧を放つ。当たった敵は数秒間、継続ダメージを受ける(スフィア盤で解放)',
        baseMult:0.55, maxMult:1.1, mode:'aoe', radius:3.8, vfxColor:0x5ac95a,
        dotFrac:0.4, dotDuration:3.0, unlockKey:'skill1Alt'
      },
      // 上位職専用スキル(転身と同時に習得。常軌を逸した速さで斬り抜ける)
      bloodrush: {
        key:'bloodrush', name:'血刀一閃', icon:'🩸', desc:'バーサーカーに転身した証。常軌を逸した速さで斬り抜ける(転身で習得)',
        baseMult:1.3, maxMult:2.8, mode:'line', length:7.5, width:1.7, vfxColor:0xff5a3a,
        movement:'dash', dist:5.8, duration:0.15, unlockKey:'job'
      }
    },
    mage: {
      dash: {
        key:'dash', name:'巨大魔弾', icon:'🔮', desc:'大きな魔法弾を放ち、着弾点周辺の敵を巻き込む',
        baseMult:1.3, maxMult:2.9, mode:'orb', orbRadius:1.6, orbSpeed:11, orbRange:15, vfxColor:0x7ec8ff,
        movement:null
      },
      retreat: {
        key:'retreat', name:'退避の魔陣', icon:'🛡️', desc:'魔法を放ち、後方へ転移する',
        baseMult:1.4, maxMult:2.8, mode:'single', vfxColor:0xb08aff,
        movement:'retreat', dist:3.4, duration:0.24
      },
      /* 幻影歩法(MAGE-001 / WORK 4)。魔法使いの戦い方は「敵の状態を観察し、
         行動を誘導し、有利な距離を作る」こと ―― これは誘導の側を担う。
         ステップで下がりながら、いた場所に幻影を残す。敵は幻影のほうへ
         向かうが、命中判定はプレイヤーの座標のままなので空振りする
         (core/decoy.js)。ダメージは持たない。
         釣られ方は敵ごとに違う(DECOY_PULL)ので、これが必須の攻略法には
         ならない ―― 使わなくても勝てて、使うと有利、の幅にしてある */
      phantom: {
        key:'phantom', name:'幻影歩法', icon:'👣', desc:'後方へ退きながら、いた場所に幻影を残す。敵の狙いをそちらへ逸らせる(ダメージは無い)',
        baseMult:0, maxMult:0, mode:'phantom', vfxColor:0x9fd8ff,
        movement:'retreat', dist:3.6, duration:0.26
      },
      spin: {
        key:'spin', name:'魔導旋風', icon:'🌌', desc:'周囲に魔力の渦を発生させる',
        baseMult:0.9, maxMult:2.0, mode:'aoe', radius:4.8, vfxColor:0x8a6aff,
        movement:'spin', duration:0.45
      },
      barrier: {
        key:'barrier', name:'魔導障壁', icon:'🔷', desc:'杖を掲げて魔法障壁を展開する。命中を受けると弾き、HPを少し吸収する(発動中は無敵)',
        mode:'barrier', vfxColor:0x8a6aff, duration:0.5, healFrac:0.12
      },
      // 新スキル(スフィア盤「連鎖雷撃の会得」で解放): 最初の的に当たった
      // 稲妻が、近くのもう1体へ減衰しつつ飛び移る
      chain: {
        key:'chain', name:'連鎖雷撃', icon:'⚡', desc:'雷撃を放つ。命中した敵の近くにいる別の敵へも雷が飛び移る(スフィア盤で解放)',
        baseMult:1.0, maxMult:2.2, mode:'chain', vfxColor:0x8ac8ff,
        chainRadius:6.5, chainMul:0.6, unlockKey:'skill1Alt'
      },
      // 上位職専用スキル(転身と同時に習得。周囲に強力な魔力の波動を放つ)
      nova: {
        key:'nova', name:'天の焦土', icon:'🌠', desc:'魔導士に転身した証。周囲に強力な魔力の波動を放つ(転身で習得)',
        baseMult:1.6, maxMult:3.2, mode:'aoe', radius:5.4, vfxColor:0xb08aff,
        dotFrac:0.5, dotDuration:4.0, unlockKey:'job'
      }
    },
    archer: {
      dash: {
        key:'dash', name:'三連射', icon:'🏹', desc:'後退しながら矢を三連射する(一発ごとの威力は控えめ)',
        baseMult:0.8, maxMult:1.6, mode:'burst3', vfxColor:0xe8d38a,
        movement:'retreat', dist:3.4, duration:0.34
      },
      retreat: {
        key:'retreat', name:'五月雨射ち', icon:'🎯', desc:'前方へ五本の矢を扇状に放つ。近い敵を追尾する',
        baseMult:0.85, maxMult:1.7, mode:'fan5', vfxColor:0xdcbf7a,
        movement:null
      },
      spin: {
        key:'spin', name:'回転乱れ撃ち', icon:'🎯', desc:'回転しながら周囲に矢をばら撒く',
        baseMult:0.8, maxMult:1.9, mode:'aoe', radius:5.2, vfxColor:0xffcf7a,
        movement:'spin', duration:0.4
      },
      barrier: {
        key:'barrier', name:'弓の盾構え', icon:'🔰', desc:'弓を体の前に掲げて構える。命中を受けると弾き、HPを少し吸収する(発動中は無敵)',
        mode:'barrier', vfxColor:0xffcf7a, duration:0.5, healFrac:0.12
      },
      // 新スキル(スフィア盤「貫通の一矢の会得」で解放): 直線上の敵を
      // 全て貫通する一射
      pierce: {
        key:'pierce', name:'貫通の一矢', icon:'🏹', desc:'渾身の一射で、直線上の敵を全て貫通する(スフィア盤で解放)',
        baseMult:1.2, maxMult:2.6, mode:'line', length:11, width:1.3, vfxColor:0xe8d38a, unlockKey:'skill1Alt'
      },
      // 上位職専用スキル(転身と同時に習得。貫通の一矢をさらに超える必中の一射)
      skyPierce: {
        key:'skyPierce', name:'天賦の一矢', icon:'🦅', desc:'鷹の目に転身した証。貫通の一矢をさらに超える必中の一射(転身で習得)',
        baseMult:1.5, maxMult:3.0, mode:'line', length:14, width:1.5, vfxColor:0x6adfc0, unlockKey:'job'
      }
    }
  };

  /* 影の旅人の Skill 1(WANDERER-RENEWAL-001)。第一章の固定 Skill 1 の枠 'retreat' に
     「影残し」を置く(UI-002 HD-1 の各職の 'retreat' と同じ作法)。定義は core/wanderer-style.js */
  CHARGE_VARIANTS_BY_CLASS.wanderer = { retreat: Object.assign({}, WANDERER_SKILL1) };

  const SKILL2_BY_CLASS = {
    warrior: { name:'地裂斬', icon:'⚡', desc:'地を裂きながら前方遠くまで斬撃を飛ばす', cd:9, mult:2.0 },
    rogue:   { name:'三連投げナイフ', icon:'🔪', desc:'短剣を3連続で投げつける', cd:8, mult:0.75 },
    /* 観測の灯(WORK 3 / DEC-001)。答えを表示するスキルにはしない ――
       水鏡の影のような怪異が元から持っている「観察できる差」(波紋の間隔・
       向き直りの速さ・予兆の深さ。core/mirror-shade.js)を広げるだけで、
       どれが本体かはプレイヤーが決める。使わなくても同じ情報は観察できる
       ので、他職でも攻略できる ―― 魔法使いは「観察しやすい」だけ。
       ダメージを持たないので mult は 0 */
    mage:    { name:'観測の灯', icon:'🔍', desc:'静かな灯りを掲げ、周囲の怪異の挙動の違いをしばらく見やすくする(ダメージは無い)', cd:14, mult:0 },
    archer:  { name:'爆弾投げ', icon:'💣', desc:'目の前に広範囲の爆弾を投げ込む', cd:9, mult:1.7 },
  };

  /* ---- スキル2の新規選択肢(スフィア盤で解放) ----
     既存のSKILL2_BY_CLASSは1クラス1種類・専用のcast関数(castGroundSplit等)
     を持つ凝った演出だったので、そちらは変更せず残す。新しい方は
     executeVariant()の汎用モード(aoe/single+movement)にそのまま乗せて、
     専用cast関数を増やさずに済ませてある(castSkill2の分岐を参照) */
  const SKILL2_ALT_BY_CLASS = {
    // executeVariant()はchargeRatio(=1で固定、下記)でbaseMult〜maxMultを
    // 補間するため、charge非依存のスキル2でも両方に同じ値を入れてある
    warrior: { key:'skill2alt', name:'崩し撃', icon:'💢', desc:'渾身の一撃で敵の体幹を大きく崩す(スフィア盤で解放)',
      cd:11, baseMult:2.4, maxMult:2.4, mode:'aoe', radius:3.0, vfxColor:0xff8844 },
    rogue:   { key:'skill2alt', name:'影撃', icon:'🌒', desc:'瞬時に間合いを詰め、死角から斬りつける(スフィア盤で解放)',
      cd:10, baseMult:2.6, maxMult:2.6, mode:'single', vfxColor:0xc9a24b, movement:'dash', dist:5.5, duration:0.16 },
    mage:    { key:'skill2alt', name:'業火の環', icon:'🔥', desc:'周囲に業火を撒き散らす。当たった敵は継続ダメージを受ける(スフィア盤で解放)',
      cd:12, baseMult:1.1, maxMult:1.1, mode:'aoe', radius:4.4, vfxColor:0xff6a3a, dotFrac:0.4, dotDuration:3.0 },
    archer:  { key:'skill2alt', name:'追尾弾', icon:'🎯', desc:'追尾する矢を3連続で放つ(スフィア盤で解放)',
      cd:10, baseMult:0.75, maxMult:0.75, mode:'burst3', vfxColor:0xdcbf7a, homing:true },
  };

  /* ---- Skill 2 の「閃き」(Chapter 1) ----
     全体基本仕様 §18 / Chapter 1 仕様 §11。同行者から技を教わるのでは
     なく、同行者の工夫を見た主人公が、それを自分の戦い方へ翻訳する。
     だから演出は「習得しました」ではなく、主人公の側の一言で終える。

     習得 = 装備。既存の実装では Skill 2 は専用ボタンに固定で載っている
     ので、閃いた瞬間にボタンが現れることがそのまま自動装備になっている
     (選ばせる画面は挟まない)。新しいスキル定義も報酬テーブルも足さず、
     開けるのは既に各職業が持っている SKILL2_BY_CLASS の1つだけ。 */
  function grantChapter1Skill2(){
    const before = !!state.learnedSkill2;
    const r = learnSkill2(state);
    if(!r.changed) return false;
    const def = activeSkill2Def(rigKeyOf(state.classDef));
    state.skill2CD = 0;               // 閃いた直後にすぐ試せる
    sfx('levelUp');
    spawnToast(def ? `✴️ 閃いた ―― ${def.icon} ${def.name}(自動で装備した)`
                   : '✴️ 新しい戦い方を閃いた', null, 'system');
    // ボタンをその場で出す(updateCooldownRings が .locked を外す)
    const icon = document.getElementById('btn-skill2-icon');
    if(icon && def) setGlyphOrText(icon, currentSwordsmanGlyphIds().skill2, def.icon);
    updateCooldownRings();
    return before !== true;
  }

  /* 現在選ばれているスキル2の定義を返す(未解放ならaltを選んでいても
     強制的にdefaultへ戻す)。

     剣士の default は Chapter 1 の閃きで手に入る「崩し斬り」(D-04)。
     以前ここにあった地裂斬(SKILL2_BY_CLASS.warrior)は消していない ――
     スフィア盤・ランク・セーブが参照する枠として残してあり、崩し斬りの
     数値が正式に決まるまでの比較対象でもある。他の3職は今まで通り。 */
  function defaultSkill2Def(classKey){
    if(classKey === 'warrior') return CRUSH_SLASH;
    /* 影の旅人(呼び出し側が rigKeyOf で 'wanderer' を渡す): 道で閃く「影渡り」
       (core/wanderer-style.js、WANDERER-RENEWAL-001) */
    if(classKey === 'wanderer') return WANDERER_SKILL2;
    if(classKey === 'archer' && state.job === 'hawkEye') return HAWK_SKILL;   // 鷹襲(core/hawk.js)
    return SKILL2_BY_CLASS[classKey];
  }
  function activeSkill2Def(classKey){
    if(state.skill2Choice==='alt' && skill2AltAvailable() && SKILL2_ALT_BY_CLASS[classKey]) return SKILL2_ALT_BY_CLASS[classKey];
    return defaultSkill2Def(classKey);
  }

  /* ---- 必殺技の新規選択肢(スフィア盤で解放) ----
     CLASSES[key].ultと同じフィールド構成(radial/sweep/aimed等)で
     書けるようにしてあるので、fireUltimate()側に新しいコードは
     ほぼ要らない(唯一の追加はexecuteThreshold/executeMul、後述)。
     ロールごとに既存必殺技とは違う「形」を選んである:
     剣士=単発大爆発→多段の乱舞、盗賊=範囲乱舞→単体処刑、
     魔法使い=中規模の着弾→長い溜めの超big着弾、弓師=瞬間全方位→
     持続する広範囲の雨、という組み合わせ */
  const ULT_ALT_BY_CLASS = {
    warrior: { name:'阿修羅', icon:'👹', cd:20, vfxColor:0xff6a3a,
      radial:true, sweep:true, sweepDur:0.9, sweepArrows:26, radius:4.0, mult:1.7 },
    rogue:   { name:'処刑人の一撃', icon:'🔪', cd:18, vfxColor:0xc9a24b,
      aimed:true, aimDist:6.0, aimMax:1.6, aimRadiusMul:1.3, aimDmgMul:1.6, aimMpPerSec:14,
      radius:2.2, mult:2.6, executeThreshold:0.35, executeMul:2.0 },
    mage:    { name:'絶対零度', icon:'❄️', cd:26, vfxColor:0x9fe0ff,
      aimed:true, aimDist:7.0, aimMax:2.6, aimRadiusMul:2.0, aimDmgMul:2.0, aimMpPerSec:18,
      radius:4.0, mult:3.8 },
    archer:  { name:'百矢の雨', icon:'🌧️', cd:22, vfxColor:0xffe0a0,
      radial:true, sweep:true, sweepDur:1.3, sweepArrows:36, radius:9.0, mult:1.0 },
  };

  /* =========================================================
     武器別の必殺技(#武器切り替え + 必殺技)

     ■ なぜ「サブ武器だけ」なのか
     必殺技には既に3つの出どころがある ―― 基礎職の ult / スフィア盤で
     解放する別の型(ULT_ALT_BY_CLASS)/ 上位職専用(JOB_ULT_BY_JOB)。
     ここに「武器で決まる必殺技」を無条件に被せると、プレイヤーが
     スフィアを割いて選んだ型も、転身して手に入れた到達点も、武器を
     持ち替えた瞬間に消えてしまう。

     一方でメイン武器側の必殺技は、資料が挙げている姿(剣士=大きく踏み込む
     強斬撃=渾身の斬撃、弓師・鷹の目=引き絞って直線を貫く=穿ちの一矢 /
     天翔ける鏃)と既に一致している。**足りていないのはサブ武器の方**で、
     槍・刀・魔法の剣・ボウガンへ持ち替えても大剣/双剣/杖/小弓の必殺技が
     そのまま出ていた。

     そこでサブ武器にだけ専用の型を与える。これで
     「今この必殺技を使いたいから武器を変更する」という判断が生まれ、
     かつ既存の選択(スフィア・転身)は一切潰さない。

     ■ 数値は「型」ではなく「格」から引き継ぐ
     mult / radius は今装備している段(基礎 / スフィア / 上位職)の値へ
     倍率を掛けて出す。転身して強くなった実感は武器を持ち替えても消えない。

     ■ リキャストは元から共通
     ult.cd はどこからも読まれていない(必殺ゲージ ULT_GAUGE_MAX と
     発動直後の 1.5 秒ロックアウトだけが発動条件)。つまり「リキャストの
     共通化」は既に成立していて、武器を持ち替えてゲージを踏み倒すことは
     できない。ここでは何も変えない。
  ========================================================= */
  const WEAPON_ULT_BY_KEY = {
    // 槍: 大剣の「薙ぐ」に対して「突き抜ける」。前方へ深く踏み込み、
    // 狭い範囲を一撃で貫く ―― reach を伸ばし radius を絞る
    spear: {
      name:'烈風の一突き', icon:'🔱', vfxColor:0x9fd8ff, clip:'ultSpear',
      shape:{ reach:5.2 },
      multMul:1.15, radiusMul:0.62,
    },
    // 刀: 双剣の手数に対して「抜刀の二段」。踏み込んで斬り、返しで斬る
    katana: {
      name:'月影・二段', icon:'⚔️', vfxColor:0xbfe8ff, clip:'ultKatana',
      shape:{ reach:2.6, hits:2, hitInterval:0.16 },
      multMul:1.30, radiusMul:0.85,
    },
    // 魔法の剣: 杖の遠隔メテオに対して「近接の三連」。魔法使いが
    // 間合いへ踏み込む選択肢そのものになる
    spellblade: {
      name:'星霜斬', icon:'✨', vfxColor:0xc9a8ff, clip:'ultSpellblade',
      shape:{ reach:2.2, hits:3, hitInterval:0.13 },
      multMul:0.95, radiusMul:0.80,
    },
    // ボウガン: 小弓の「素早い連射」に対して「大きな溜めからの強射」。
    // aimed にすることで、既存の溜め(beginUltAim / ultHold クリップ)が
    // そのまま「引き絞る」演出になる
    crossbow: {
      name:'貫穿の一矢', icon:'🎯', vfxColor:0xffd27a,
      shape:{ aimed:true, aimDist:8.0, aimMax:2.0, aimRadiusMul:1.25, aimDmgMul:2.0, aimMpPerSec:12 },
      multMul:1.55, radiusMul:0.55,
    },
  };

  /* 段(基礎/スフィア/上位職)の数値へ、武器の型を被せる。
     型に関わるフラグは必ず一度落としてから入れ直す ―― 例えば弓師の段は
     radial:true を持っているので、消さずに aimed を足すと両方の分岐に
     引っかかって挙動が壊れる。 */
  const ULT_SHAPE_KEYS = ['radial','sweep','aimed','reach','hits','hitInterval',
                          'aimDist','aimMax','aimRadiusMul','aimDmgMul','aimMpPerSec',
                          'sweepDur','sweepArrows','arrowCount','executeThreshold','executeMul',
                          'drawShot','clip','aimMin','aimMove','length','width','shotSpeed'];

  function applyWeaponUlt(tier, w){
    const out = Object.assign({}, tier);
    ULT_SHAPE_KEYS.forEach(k=>{ delete out[k]; });
    Object.assign(out, w.shape || {});
    out.name = w.name;
    out.icon = w.icon;
    if(w.vfxColor != null) out.vfxColor = w.vfxColor;
    if(w.clip) out.clip = w.clip;
    out.mult = +((tier.mult || 1) * (w.multMul || 1)).toFixed(2);
    out.radius = +((tier.radius || 3.6) * (w.radiusMul || 1)).toFixed(2);
    return out;
  }

  /* 上位職専用の必殺技(#9/#35の続き。2026-08-30改訂)。ULT_ALT_BY_CLASS
     (スフィア盤で解放する「別の型」)とは違い、こちらは転身の到達点その
     ものとして常に最優先で使われる(recomputeStats参照)。新しい当たり
     判定の形は増やさず、各職の基礎必殺技と全く同じ形(warrior/rogue=単発
     範囲、mage=狙い撃ち溜め、archer=旋回連続判定)のまま数値だけを
     大きく強化してある ―― 判定ロジックはfireUltimate()側がult.radial/
     aimed等のフィールドを見て分岐するだけの汎用実装なので、この形さえ
     踏襲すれば新しいクラス分岐を一切書かずに済む */
  const JOB_ULT_BY_JOB = {
    battleKnight: { name:'覇王の一閃', icon:'👑', cd:20, vfxColor:0xffcf6a,
      radius:4.8, mult:5.2 },   // 基礎(渾身の斬撃 mult:3.2)から+62%
    berserker:    { name:'血刃乱舞', icon:'🩸', cd:16, vfxColor:0xff5a3a,
      radius:3.9, mult:6.0 },   // 基礎(影閃乱舞 mult:3.6)から+67%
    archmage:     { name:'天変異変', icon:'🌠', cd:22, vfxColor:0xb08aff,
      aimed:true, aimDist:6.5, aimMax:2.2, aimRadiusMul:2.1, aimDmgMul:2.2, aimMpPerSec:16,
      radius:4.3, mult:5.4 },  // 基礎(メテオフォール mult:3.4)から+59%
    hawkEye:      { name:'天翔ける鏃', icon:'🦅', cd:18, vfxColor:0x6adfc0,
      ...BOW_ULT, length:26, radius:8.6, mult:4.3, hawk:true },   // 基礎(穿ちの一矢 mult:2.6)から+65%。引き切ると × aimDmgMul
  };

  function updateSkillButtonIcon(){
    const icon = document.getElementById('btn-charge-icon');
    if(!icon || !state.classDef) return;
    const variant = activeSkill1Variant();
    setGlyphOrText(icon, currentSwordsmanGlyphIds().skill1, variant.icon);
  }

  function getChargeVariants(){
    // 影の旅人は自分の Skill 1(影残し。rigKeyOf、WANDERER-RENEWAL-001)
    return CHARGE_VARIANTS_BY_CLASS[rigKeyOf(state.classDef)] || CHARGE_VARIANTS_BY_CLASS.warrior;
  }

  /* 第一章(本編)では、旧セーブに残る「変化系」の技を使わない・見せない(PROGRESSION-003)。
     スフィア盤で解放した Skill 1 の新技・Skill 2 / 必殺技の alt・上位職専用の技。
     セーブの値(unlocked*Alt / skillChoice / skill2Choice / ultChoice / job)はそのまま
     残し、戦闘・HUD・鑑定所はこの判定を通して読む。テストモードは今まで通り */
  function skill1VariantUsable(v){
    if(!v) return false;
    /* 第一章(本編)の Skill 1 は職業固有の既定の技に固定し、付け替えない(PROGRESSION-005、
       Human Decision C-1)。どの技が既定かは defaultSkill1For / CHAPTER1_SKILL1 が持つ
       (各職の正式な技は未決定。ここでは決めない) */
    if(!legacyGrowth()) return v.key === defaultSkill1For(state.classDef.key);
    if(!v.unlockKey) return true;
    return v.unlockKey === 'job' ? !!state.job : !!state.unlockedSkill1Alt;
  }
  function skill2AltAvailable(){ return legacyGrowth() && !!state.unlockedSkill2Alt; }
  function ultAltAvailable(){ return legacyGrowth() && !!state.unlockedUltAlt; }

  /* いま Skill 1 で使う技。選ばれている技が使えなければ、新規開始・交代と
     同じ既定の技(defaultSkill1For)にする */
  function activeSkill1Variant(){
    const variants = getChargeVariants();
    const chosen = variants[state.skillChoice];
    if(skill1VariantUsable(chosen)) return chosen;
    return variants[defaultSkill1For(state.classDef.key)] || variants.retreat;
  }

  function toggleAppraisal(){
    if(state.dialogueActive) return;
    if(state.activeOverlay==='appraisal'){ setOverlay('none'); return; }
    if(state.activeOverlay!=='none') return;
    if(!state.started) return;
    /* テストモード(Combat Design Audit 2 / Phase K)では、酒場の鍛冶屋の
       前まで行かなくてもこの画面を開ける。鑑定所は「スキル選択」と
       「スフィア盤」のタブをそのまま持っているので、ここを開けるように
       するだけで、各職業のスキル入れ替えも育成盤の検証もできる ――
       Test Mode専用の別UIを新設する必要がない。
       セーブは saveGame() が state.testMode で必ず弾くため、ここで何を
       いじっても通常プレイの進行/解放状況には一切書き戻らない。 */
    if(!state.testMode){
      if(!smithFacilityAvailable(state)) return;   // 鍛冶士の加入前は施設が無い(PROGRESSION-004)
      if(currentWorldKey!=='tavern') return;
      if(state.pos.distanceTo(SMITH_POS) >= 3) return; // talk to the blacksmith instead of anywhere in town
    }
    setOverlay('appraisal');
  }

  function toggleScenarioSelect(){
    if(state.dialogueActive) return;
    if(state.activeOverlay==='scenario'){ setOverlay('none'); return; }
    if(state.activeOverlay!=='none') return;
    if(!state.started) return;
    if(state.sortied) return; // already sortied, nothing to pick
    if(state.pos.distanceTo(BARTENDER_POS) >= 3) return; // now talk to the bartender instead of anywhere in town
    /* 洋館の後の交代(剣士 → 魔法使い)が鍛冶士との再会を待つ間は、出撃の一覧を開かない。
       開く入口(店主を調べる・F キー・パッドの十字キー上)はすべてここを通る(CAMERA-001) */
    if(chapter1SortieHeld()){ sfx('ui'); spawnToast('🍺 店主「鍛冶士が奥で待ってる。先に顔を見せてやれ」'); return; }
    setOverlay('scenario');
  }

  /* One confirmation dialog, reused wherever an action is hard to undo.
     Resolves through callbacks rather than window.confirm so it can be styled
     and so it never blocks the render loop. */
  let confirmPending = null;
  function askConfirm(title, text, onYes, opts){
    opts = opts || {};
    confirmPending = onYes;
    document.getElementById('confirm-title').textContent = title;
    document.getElementById('confirm-text').innerHTML = text;
    document.getElementById('confirm-ok').textContent = opts.okLabel || 'はい';
    document.getElementById('confirm-cancel').textContent = opts.cancelLabel || 'キャンセル';
    document.getElementById('confirm-overlay').classList.add('active');
  }
  function closeConfirm(run){
    document.getElementById('confirm-overlay').classList.remove('active');
    const cb = confirmPending;
    confirmPending = null;
    if(run && cb) cb();
  }

  /* 鑑定所のタブのうち、旧ハクスラ系のもの(ステータス配分=レベルアップの
     振り分け、奥義の環=スフィア盤)は Chapter 1 の本編では出さない(WORK 12.1)。
     商店も第一章では出さない(HD-3、PROGRESSION-007) ―― 第一章の消耗品は宝箱・敵・
     シナリオで限られた数だけ手に入るもので、「稼いで買い込む」流れを作らない。
     仕組みは Chapter 2 の基盤として残し、テストモードでは今までどおり開ける */
  const LEGACY_AP_TABS = ['stat', 'sphere', 'shop'];
  function apTabAvailable(name){ return legacyGrowth() || LEGACY_AP_TABS.indexOf(name) < 0; }
  function syncApTabsVisibility(){
    document.querySelectorAll('.ap-tab').forEach(t=>{
      t.style.display = apTabAvailable(t.dataset.tab) ? '' : 'none';
    });
    if(!apTabAvailable(currentApTab())){
      const gear = Array.from(document.querySelectorAll('.ap-tab')).find(t=>t.dataset.tab==='gear');
      if(gear) gear.click();
    }
  }

  function refreshAppraisal(){
    syncApTabsVisibility();
    /* 第一章の鍛冶屋は装備を管理・確認する場所(HD-2)で、鑑定は無い。
       テストモード(鑑定・強化がある)は従来の名前のまま */
    document.querySelector('#appraisal-overlay .appraisal-title').textContent = legacyGrowth() ? '鑑定所' : '鍛冶屋';
    document.getElementById('ap-gold').textContent = state.inventory.gold;
    document.getElementById('ap-gem').textContent = state.inventory.gem;
    // WI-A5: 素材の所持数は Chapter 1 では出さない(値は保持)
    const apGemWrap = document.getElementById('ap-gem-wrap');
    if(apGemWrap) apGemWrap.style.display = legacyGrowth() ? '' : 'none';
    STAT_KEYS.forEach(k=>{
      const el = document.getElementById('ap-alloc-'+k);
      if(!el) return;
      el.textContent = allocDraft[k];
      // show unapplied points distinctly, so the state of the panel is obvious
      el.style.color = (allocDraft[k] !== allocPoints[k]) ? '#ffd27a' : '';
    });
    const remaining = diceTotal - allocPointsSpent(allocDraft);
    document.getElementById('ap-alloc-remaining').textContent = remaining;
    const applyBtn = document.getElementById('ap-apply-btn');
    if(applyBtn){
      applyBtn.textContent = allocDraftDirty() ? '反映する（未反映あり）' : '反映済み';
      applyBtn.disabled = !allocDraftDirty();
      applyBtn.style.opacity = allocDraftDirty() ? '1' : '0.5';
    }
    renderGearPanel();
    renderSkillPanel();
    renderSpherePanel();
    renderShopPanel();
    ['potion','mppotion'].forEach(k=>{
      const chip = document.getElementById('loot-'+k); if(chip) chip.textContent = state.inventory[k];
    });
  }

  function renderEquipPanel(){
    const panel = document.getElementById('ap-panel-equip');
    if(!panel) return;   // tab removed - kept only so any stray call is harmless
    const lvl = state.equipLevel;
    const maxLv = EQUIP_COSTS.length;
    let html = `<div class="ap-equip-current">現在の武具強化: <b>+${lvl}</b> (攻撃力 +${lvl*4})</div>`;
    if(lvl >= maxLv){
      html += `<div class="ap-maxed">最大強化まで到達しました</div>`;
    } else {
      const cost = EQUIP_COSTS[lvl];
      const can = state.inventory.gold>=cost.gold && state.inventory.shard>=cost.shard;
      html += `
        <div class="ap-upgrade-row">
          <div>次の強化 (+${lvl+1}): 攻撃力+4</div>
          <div class="ap-cost">🪙${cost.gold} 🔩${cost.shard}</div>
          <button type="button" id="ap-equip-btn" ${can?'':'disabled'}>強化する</button>
        </div>`;
    }
    panel.innerHTML = html;
    const btn = document.getElementById('ap-equip-btn');
    if(btn){
      btn.addEventListener('click', ()=>{
        const cost = EQUIP_COSTS[state.equipLevel];
        if(state.inventory.gold<cost.gold || state.inventory.shard<cost.shard) return;
        state.inventory.gold -= cost.gold;
        state.inventory.shard -= cost.shard;
        state.equipLevel++;
        recomputeStats();
        refreshAppraisal();
      });
    }
  }

  // rough single number for comparing pieces, so "best" has a meaning
  function gearScore(it){ return (it.atkBonus||0)*3 + (it.hpBonus||0) + (it.specialId?15:0); }

  // ▲/▼ 比較チップ: 一覧の各品が「今その部位に装備している物」と比べて
  // 攻撃/HPがどちらに動くかを一目で見せる。差が0の項目は出さないので、
  // 完全に同じ性能の品を並べたときは何も表示されない。比較先が空(未装備)
  // なら比較の意味がないので何も出さない
  function gearCompareChip(item){
    const cur = state.equipped[item.slot];
    if(!cur || cur.id===item.id) return '';
    const dAtk = (item.atkBonus||0) - (cur.atkBonus||0);
    const dHp = (item.hpBonus||0) - (cur.hpBonus||0);
    const parts = [];
    if(dAtk) parts.push(`<span class="${dAtk>0?'gear-up':'gear-down'}">${dAtk>0?'▲':'▼'}攻撃${dAtk>0?'+':''}${dAtk}</span>`);
    if(dHp) parts.push(`<span class="${dHp>0?'gear-up':'gear-down'}">${dHp>0?'▲':'▼'}HP${dHp>0?'+':''}${dHp}</span>`);
    if(!parts.length) return '';
    return `<div class="gear-item-compare">${parts.join(' ')}</div>`;
  }

  // equips the strongest usable piece in every slot
  // バグ修正: 以前はここで state.equipped[slot] を直接書き換えていたため、
  // 武器スロットが別のweaponType(native/alt)の武器に切り替わっても
  // state.usingAltWeaponが更新されず、swapPlayerWeaponVisual()も呼ばれず、
  // 見た目とモーションだけ古い武器種のまま残ってしまっていた。
  // 通常の装備直しと同じequipItem()経由にして、この2つを確実に伴わせる
  function equipBestGear(){
    let changed = 0;
    ['weapon','upper','lower'].forEach(slot=>{
      let best = state.equipped[slot];
      state.equipmentInventory.forEach(it=>{
        if(it.slot!==slot) return;
        if(!it.identified) return;              // can't judge what isn't appraised
        if(!canEquipItem(it)) return;  // レベル(テストモードのみ)・武器種で装備できない品(WORK 12.1)
        if(!best || gearScore(it) > gearScore(best)) best = it;
      });
      if(best && best !== state.equipped[slot]){ equipItem(best); changed++; }
    });
    spawnLog(changed ? `⚙️ ${changed}部位を最強装備に更新した` : '⚙️ すでに最適な装備だ');
    refreshAppraisal();
  }

  // 武器の weaponType を、そのクラスの native/alt どちらに当たるか
  // 人が読める短いラベルに変える(装備欄・一覧のタグ表示用)
  function weaponTypeLabel(clsKey, weaponType){
    const wt = WEAPON_TYPES[clsKey];
    if(!wt) return '';
    if(weaponType === wt.alt.key) return wt.alt.icon + ' ' + wt.alt.name;
    return wt.native.icon + ' ' + wt.native.name;
  }

  /* 装備品タブで選んでいる部位(UI-002-J)。左の部位を選ぶと、右の一覧にはその部位の
     候補だけが並ぶ。画面を閉じても保持する(ページを読み込み直すと武器に戻る)。
     セーブには入れない ―― 見せ方の状態で、ゲームの進行とは関係がない */
  const GEAR_SLOTS = [['weapon','⚔️ 武器'], ['upper','🎽 上半身'], ['lower','👖 下半身']];
  let gearSlotView = 'weapon';

  function renderGearPanel(){
    const panel = document.getElementById('ap-panel-gear');
    const isEquipped = item => ['weapon','upper','lower'].some(sl=> state.equipped[sl] && state.equipped[sl].id===item.id);

    /* ---- 左: 装備中の部位(UI-002-J)。部位を選ぶボタンと「外す」を並べる(ボタンは入れ子にしない) ---- */
    let html = '<div class="gear-layout"><div class="gear-side"><div class="gear-slot-row">';
    GEAR_SLOTS.forEach(([slot,label])=>{
      const eq = state.equipped[slot];
      const owned = state.equipmentInventory.filter(it=> it.slot===slot).length;
      const selected = slot === gearSlotView;
      // 武器スロットは、装備中のアイテムが刻んでいる weaponType をそのまま
      // タグとして見せる。2武器切り替えはここが唯一の入り口 ―― 別の
      // weaponType を持つ武器を装備し直すだけで、モーション・数値・見た目が
      // まるごと切り替わる(equipItem/unequipSlotを参照)
      const weaponTypeTag = (slot==='weapon' && eq && eq.weaponType && state.classDef)
        ? `<span class="gear-slot-weapontype">${weaponTypeLabel(state.classDef.key, eq.weaponType)}</span>` : '';
      const stat = eq ? `${eq.atkBonus?'攻撃+'+eq.atkBonus+' ':''}${eq.hpBonus?'HP+'+eq.hpBonus:''}` : '';
      html += `<div class="gear-slot${selected ? ' selected' : ''}">
        <button type="button" class="gear-slot-select" data-gear-slot="${slot}" aria-pressed="${selected ? 'true' : 'false'}">
          <span class="gear-slot-label">${label}<span class="gear-slot-count">所持 ${owned}</span></span>
          <span class="gear-slot-name">${eq ? eq.name : '(未装備)'}</span>
          ${eq ? `<span class="gear-slot-meta">${weaponTypeTag}<span class="gear-slot-stat">${stat}</span></span>` : ''}
          ${eq && eq.specialId ? `<span class="gear-slot-special">⭐ ${eq.specialDesc}</span>` : ''}
        </button>
        ${eq ? `<button type="button" class="gear-item-btn gear-unequip-btn" data-unequip="${slot}">外す</button>` : ''}
      </div>`;
    });
    html += '</div></div>';

    // ボス由来の能力(ボス能力/スキル3/常時パッシブ)は「スキル」タブに
    // まとめた(装備品タブは装備品だけにする、というUI整理のため)。
    // renderSkillPanel()を参照

    /* ---- 右: 道具と、選んだ部位の候補の一覧(UI-002-J) ---- */
    html += `<div class="gear-main"><div class="gear-tools">
        <button type="button" class="gear-tool-btn" id="gear-best-btn">⚙️ 最強装備</button>
        ${legacyGrowth() ? '<button type="button" class="gear-tool-btn" id="gear-identify-all-btn">🔍 一括鑑定</button>' : ''}
        <button type="button" class="gear-tool-btn sell-all" id="gear-sell-all-btn">🪙 まとめて売却</button>
        <span class="gear-legend"><i class="lg-ok"></i>装備可 <i class="lg-hi"></i>${legacyGrowth() ? 'Lv不足' : '装備できない'} <i class="lg-eq"></i>装備中</span>
      </div>`;

    // UI-002-F: 所持品の一覧だけをスクロールさせる入れ物(装備枠・道具・閉じるは動かない)
    const slotLabel = (GEAR_SLOTS.find(([sl])=> sl===gearSlotView) || GEAR_SLOTS[0])[1];
    html += `<div class="gear-item-list" data-gear-slot="${gearSlotView}" aria-label="${slotLabel}の候補">`;
    const candidates = state.equipmentInventory
      .map((item,idx)=>({item, idx}))
      .filter(({item})=> item.slot === gearSlotView);
    if(state.equipmentInventory.length===0){
      html += '<div class="gear-empty-note">所持している装備品はありません。宝箱やボスの戦利品、強力な敵から手に入ることがあります。</div>';
    } else if(candidates.length===0){
      html += `<div class="gear-empty-note">${slotLabel}の装備品は持っていません。</div>`;
    } else {
      // auto-sorted: equipped first, then strongest first.
      // Unidentified pieces sink to the bottom.
      const sorted = candidates.sort((a,b)=>{
          const ae = isEquipped(a.item), be = isEquipped(b.item);
          if(ae!==be) return ae ? -1 : 1;
          if(a.item.identified!==b.item.identified) return a.item.identified ? -1 : 1;
          return gearScore(b.item)-gearScore(a.item);
        });
      sorted.forEach(({item,idx})=>{
        const equipped = isEquipped(item);
        const canEquip = canEquipItem(item);
        const lvClass = equipped ? 'lv-eq' : (canEquip ? 'lv-ok' : 'lv-high');
        const weaponTypeChip = (item.identified && item.slot==='weapon' && item.weaponType && state.classDef)
          ? `<span class="gear-item-weapontype">${weaponTypeLabel(state.classDef.key, item.weaponType)}</span>` : '';
        html += `<div class="gear-item-row ${item.rarity==='rare'?'rare':''} ${item.specialId?'special':''} ${lvClass}">
          <div class="gear-item-icon">${item.identified ? item.icon : '❓'}</div>
          <div class="gear-item-info">
            <div class="gear-item-name ${item.identified?'':'unidentified'}">${item.identified ? item.name : '未鑑定の装備'} ${legacyGrowth() ? `<span class="gear-lv">Lv.${item.itemLevel}</span>` : ''}</div>
            <div class="gear-item-meta">${weaponTypeChip}<span class="gear-item-stat">${item.identified ? `${item.atkBonus?'攻撃+'+item.atkBonus+' ':''}${item.hpBonus?'HP+'+item.hpBonus:''}` : '鑑定するまで効果は分からない'}</span>${item.identified && !equipped ? gearCompareChip(item) : ''}</div>
            ${item.identified && item.specialId ? `<div class="gear-item-special">⭐ ${item.specialDesc}</div>` : ''}
          </div>
          <div class="gear-item-actions">
            ${item.identified
              ? `<button type="button" class="gear-item-btn" data-equip-idx="${idx}" ${equipped||!canEquip?'disabled':''}>${equipped?'装備中':(canEquip?'装備する':(legacyGrowth() && item.itemLevel > state.level ? 'Lv不足' : '扱えない'))}</button>`
              : (legacyGrowth() ? `<button type="button" class="gear-item-btn identify" data-identify-idx="${idx}" ${state.inventory.gold<(15+item.itemLevel*3)?'disabled':''}>鑑定 🪙${15+item.itemLevel*3}</button>` : '')
            }
            ${item.identified && !equipped
              ? `<button type="button" class="gear-item-btn sell" data-sell-idx="${idx}">売却 🪙${equipmentSellPrice(item)}</button>` : ''
            }
          </div>
        </div>`;
      });
    }
    html += '</div></div></div>';
    panel.innerHTML = html;

    panel.querySelectorAll('[data-gear-slot]').forEach(btn=>{
      if(btn.tagName !== 'BUTTON') return;
      btn.addEventListener('click', ()=>{
        if(gearSlotView === btn.dataset.gearSlot) return;
        gearSlotView = btn.dataset.gearSlot;
        renderGearPanel();
      });
    });

    const bestBtn = panel.querySelector('#gear-best-btn');
    if(bestBtn) bestBtn.addEventListener('click', equipBestGear);
    const sellAllBtn = panel.querySelector('#gear-sell-all-btn');
    if(sellAllBtn) sellAllBtn.addEventListener('click', ()=>{
      // isSellableJunk()と同じ条件(08-loot-equipment.js) ―― プレビュー
      // (件数・合計額)と実際の売却対象がズレないよう、フィルタを共有する
      const targets = state.equipmentInventory.filter(isSellableJunk);
      if(targets.length===0){ spawnToast('🪙 売却できる装備がない'); return; }
      const total = targets.reduce((s,it)=> s+equipmentSellPrice(it), 0);
      askConfirm('まとめて売却', `未装備の装備 <b>${targets.length}個</b> を売却して <b>🪙${total}</b> を得ます。<br>⭐特殊効果武器・${legacyGrowth() ? 'レベル未達で' : ''}装備できない品は対象外です。よろしいですか?`, ()=>{
        sellAllJunk();
        refreshAppraisal();
      });
    });
    const identifyAllBtn = panel.querySelector('#gear-identify-all-btn');
    if(identifyAllBtn) identifyAllBtn.addEventListener('click', ()=>{
      const result = identifyAllEquipment();
      if(result.total===0) spawnToast('🔍 鑑定できる装備がない');
      else if(result.count===0) spawnToast('🪙 資金が足りず鑑定できなかった');
      else if(result.count<result.total) spawnLog(`✨ ${result.count}個を鑑定した(🪙${result.spent}) ―― 資金不足で${result.total-result.count}個は残った`);
      else spawnLog(`✨ ${result.count}個をまとめて鑑定した(🪙${result.spent})`);
      refreshAppraisal();
    });
    panel.querySelectorAll('[data-unequip]').forEach(btn=>{
      btn.addEventListener('click', ()=>{ unequipSlot(btn.dataset.unequip); refreshAppraisal(); });
    });
    panel.querySelectorAll('[data-equip-idx]').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const item = state.equipmentInventory[parseInt(btn.dataset.equipIdx)];
        if(item) equipItem(item);
        refreshAppraisal();
      });
    });
    panel.querySelectorAll('[data-identify-idx]').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const item = state.equipmentInventory[parseInt(btn.dataset.identifyIdx)];
        if(item) identifyEquipment(item);
        refreshAppraisal();
      });
    });
    panel.querySelectorAll('[data-sell-idx]').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const item = state.equipmentInventory[parseInt(btn.dataset.sellIdx)];
        if(item) sellEquipment(item);
        refreshAppraisal();
      });
    });
  }

  // 奥義の環: root→攻撃系3段/俊敏系3段の小さな2分岐ツリーを表示する。
  // 前提ノード未解放・ポイント不足の時はボタンを無効化するだけで、
  // 複雑なグラフ描画はせずシンプルな縦並びレイアウトにしてある
  // 選択中ノードの詳細を表示する行(常時展開ではなく、タップで切り替える形にして
  // 縦幅を固定に保つ)。未選択時は最後に解放したノード、無ければrootを見せる
  let sphereSelectedNode = null;
  // 盤面のレイアウト定数。tierが増えるほど中心から離れ、laneが盤面と
  // 垂直な向きへ広がる。dir別に「どちらの軸を伸ばすか」を振り分けるだけの
  // 単純な計算なので、段数やレーン数を増やしてもここは変えずに済む。
  // 操作性改善(#29系): sphereZoomを掛けた実効値で配置するズーム対応。
  // ホイール/ボタンでsphereZoomを変えてrenderSpherePanel()を呼び直すだけで、
  // 盤面サイズ自体が変わる(CSS transformではなくレイアウトそのものを
  // 拡縮するので、overflow:autoのスクロール範囲も正しく追従する)
  // 盤面配置(2026-08-30再設計): 手描きのイメージ図に合わせ、方向ごとの
  // レーンを「同じ長さの平行線が並ぶグリッド」から「rootから伸びる1本の
  // 幹が、要所でだけ枝分かれする疎な木」へ変更した。pos:{dir,depth,fan}の
  // depthがrootからの距離(リング)、fanが幹からの角度のずれ(枝分かれの
  // 度合い)で、depthが増すほどfanの角度差が開いていく=末広がりの扇形に
  // なる。旧グリッド式のようにtier×laneの全組み合わせが自動接続される
  // ことはなく、接続(requires/requiresAny)は各ノードで個別に指定した
  // ものだけが線として引かれる
  const SPHERE_RADIUS_UNIT_BASE = 62, SPHERE_FAN_STEP = 0.24; // fan 1につき約14度
  const SPHERE_CANVAS_BASE = 1200, SPHERE_CENTER_BASE = 600;
  const SPHERE_ZOOM_MIN = 0.6, SPHERE_ZOOM_MAX = 1.7;
  const SPHERE_DIR_ANGLE = { N:-Math.PI/2, E:0, S:Math.PI/2, W:Math.PI };
  let sphereZoom = 1.0;
  function sphereCanvasSize(){ return SPHERE_CANVAS_BASE * sphereZoom; }
  function sphereCenterPx(){ return SPHERE_CENTER_BASE * sphereZoom; }
  function sphereNodePixelPos(id){
    const def = SPHERE_NODES[id];
    const p = def && def.pos;
    const center = sphereCenterPx();
    if(!p || !p.depth) return {x:center, y:center};
    const r = p.depth * SPHERE_RADIUS_UNIT_BASE * sphereZoom;
    const angle = (SPHERE_DIR_ANGLE[p.dir]||0) + (p.fan||0) * SPHERE_FAN_STEP;
    return {x:center + r*Math.cos(angle), y:center + r*Math.sin(angle)};
  }
  // 現在選んでいるノードから見て、押された方向(dx/dy、いずれも-1〜1)に
  // 最も自然な次のノードを探す。「距離」だけでなく「向きの一致度」も
  // score化することで、斜め入力でも直感的な隣接ノードへ飛べるようにする
  function sphereNodeInDirection(fromId, dx, dy){
    if(dx===0 && dy===0) return null;
    const from = sphereNodePixelPos(fromId);
    const mag = Math.hypot(dx,dy) || 1;
    const ndx = dx/mag, ndy = dy/mag;
    let best = null, bestScore = Infinity;
    Object.keys(SPHERE_NODES).forEach(id=>{
      if(id===fromId) return;
      const p = sphereNodePixelPos(id);
      const vx = p.x-from.x, vy = p.y-from.y;
      const dist = Math.hypot(vx,vy);
      if(dist < 1) return;
      const dot = (vx/dist)*ndx + (vy/dist)*ndy;
      if(dot < 0.35) return;   // 押した方向からおおよそ70度以内でないと候補にしない
      const score = dist / dot;   // 近くて、かつ方向が合っているものほど小さくなる
      if(score < bestScore){ bestScore = score; best = id; }
    });
    return best;
  }
  // キーボード(矢印キー)・ゲームパッド(D-pad/スティック)共通の選択移動。
  // 選択後は必ずその場所が見える位置までスクロールする(sphereFocusNode)
  function sphereMoveSelection(dx, dy){
    const next = sphereNodeInDirection(sphereSelectedNode, dx, dy);
    if(!next) return;
    sphereSelectedNode = next;
    sphereFocusNode = next;
    renderSpherePanel();
  }
  function sphereTryQuickUnlock(){
    if(!sphereCanUnlock(sphereSelectedNode)) return;
    if(unlockSphereNode(sphereSelectedNode)) refreshAppraisal();
  }
  function sphereZoomBy(mul){
    const next = Math.max(SPHERE_ZOOM_MIN, Math.min(SPHERE_ZOOM_MAX, sphereZoom*mul));
    if(Math.abs(next-sphereZoom) < 0.001) return;
    sphereZoom = next;
    sphereFocusNode = sphereSelectedNode;
    renderSpherePanel();
  }
  // 現在アクティブな鑑定タブのキー('gear'|'stat'|'skill'|'sphere'|'shop')
  function currentApTab(){
    const t = document.querySelector('.ap-tab.active');
    return t ? t.dataset.tab : null;
  }
  function sphereTabVisible(){
    return state.activeOverlay==='appraisal' && currentApTab()==='sphere';
  }
  function cycleApTab(dir){
    const order = ['gear','stat','skill','sphere','shop'].filter(apTabAvailable);
    const idx = Math.max(0, order.indexOf(currentApTab()));
    const next = order[(idx+dir+order.length)%order.length];
    const tab = Array.from(document.querySelectorAll('.ap-tab')).find(t=>t.dataset.tab===next);
    if(tab) tab.click();
  }
  // ドラッグでのパン(マウス/タッチ共通、Pointer Events)とホイールでの
  // ズームをまとめて面倒を見る。renderSpherePanel()がinnerHTMLを丸ごと
  // 差し替えるたびに新しい.sphere-board要素へ張り直す必要があるため、
  // 呼び出し側(renderSpherePanel)から毎回呼んでもらう
  let sphereBoardDragMoved = false;
  function bindSphereBoardDrag(board){
    let dragging = false, lastX = 0, lastY = 0;
    board.addEventListener('pointerdown', e=>{
      dragging = true; sphereBoardDragMoved = false;
      lastX = e.clientX; lastY = e.clientY;
      board.classList.add('dragging');
      try{ board.setPointerCapture(e.pointerId); }catch(err){ /* 対応外環境は無視 */ }
    });
    board.addEventListener('pointermove', e=>{
      if(!dragging) return;
      const dx = e.clientX-lastX, dy = e.clientY-lastY;
      if(Math.abs(dx)>3 || Math.abs(dy)>3) sphereBoardDragMoved = true;
      if(sphereBoardDragMoved){
        board.scrollLeft -= dx; board.scrollTop -= dy;
        lastX = e.clientX; lastY = e.clientY;
      }
    });
    const endDrag = ()=>{ dragging = false; board.classList.remove('dragging'); };
    board.addEventListener('pointerup', endDrag);
    board.addEventListener('pointercancel', endDrag);
    board.addEventListener('wheel', e=>{
      e.preventDefault();
      sphereZoomBy(e.deltaY < 0 ? 1.12 : 1/1.12);
    }, {passive:false});
  }

  // 各ノードの前提(requiresAny優先、無ければ旧来のrequires)ぶんだけ
  // 結線を張る。網目なので1ノードが複数本の線を持つことがある
  function sphereEdges(){
    const lines = [];
    Object.keys(SPHERE_NODES).forEach(id=>{
      const def = SPHERE_NODES[id];
      const prereqs = def.requiresAny || def.requires || [];
      if(!prereqs.length) return;
      const p2 = sphereNodePixelPos(id);
      prereqs.forEach(pid=>{
        const p1 = sphereNodePixelPos(pid);
        lines.push({x1:p1.x, y1:p1.y, x2:p2.x, y2:p2.y, lit: sphereUnlocked(pid) && sphereUnlocked(id)});
      });
    });
    return lines;
  }

  // 一度でも有効なサイズ(clientWidth>0)で中央寄せできたら true。
  // refreshAppraisal()は非表示タブの中身も含めて全パネルを毎回描き直す
  // ため、奥義の環タブが一度も開かれていない状態でrenderSpherePanel()が
  // 呼ばれると、この時点の.sphere-boardはdisplay:noneでclientWidth/
  // Heightが0になる。その0を基準に中央寄せしてしまうと、以後は
  // 「前回のスクロール位置を復元する」側のロジックがそのゼロ値を
  // 正として保持し続けてしまう(タブを開いても直らない)。実際に
  // 表示された回だけ中央寄せを行うよう、このフラグで一度きりに制御する
  let sphereBoardCentered = false;
  // 特定ノードの位置までスクロールしてから描画してほしい時だけセットする
  // (ズーム変更・キーボード/パッドでの選択移動)。通常のクリック選択では
  // 既に画面内に見えているはずなので使わない
  let sphereFocusNode = null;
  function renderSpherePanel(){
    const panel = document.getElementById('ap-panel-sphere');
    if(!panel) return;
    // マスを選ぶたびにinnerHTMLを丸ごと差し替えるため、何もしなければ
    // .sphere-board(overflow:auto)のスクロール位置が毎回先頭に戻って
    // しまう。差し替え前に位置を控え、新しいDOMへ復元する
    const prevBoard = panel.querySelector('.sphere-board');
    const prevScrollTop = prevBoard ? prevBoard.scrollTop : null;
    const prevScrollLeft = prevBoard ? prevBoard.scrollLeft : null;
    const unlockedList = state.unlockedSphereNodes || ['root'];
    if(!sphereSelectedNode || !SPHERE_NODES[sphereSelectedNode]){
      sphereSelectedNode = unlockedList[unlockedList.length-1] || 'root';
    }
    const respecSpent = sphereSpentTotal();
    const respecCost = sphereRespecCost();
    let html = `<div class="sphere-points">✨ <b>${state.spherePoints||0}</b>pt<span class="sphere-points-note">(レベルアップ毎+1)</span>
      ${respecSpent>0 ? `<button type="button" class="sphere-respec-btn" id="sphere-respec-btn" ${state.inventory.gold<respecCost?'disabled':''}>🌀 全リセット(🪙${respecCost})</button>` : ''}
      <div class="sphere-zoom-controls">
        <button type="button" class="sphere-zoom-btn" id="sphere-zoom-out" title="縮小">🔍−</button>
        <span class="sphere-zoom-pct">${Math.round(sphereZoom*100)}%</span>
        <button type="button" class="sphere-zoom-btn" id="sphere-zoom-in" title="拡大">🔍+</button>
      </div>
    </div>`;

    // ---- 盤面本体: SVGで結線、その上にノードを絶対配置で重ねる ----
    const canvasPx = sphereCanvasSize();
    let svg = `<svg class="sphere-svg" width="${canvasPx}" height="${canvasPx}">`;
    sphereEdges().forEach(e=>{
      svg += `<line x1="${e.x1}" y1="${e.y1}" x2="${e.x2}" y2="${e.y2}" class="sphere-edge ${e.lit?'lit':''}"/>`;
    });
    svg += '</svg>';
    let nodesHtml = '';
    Object.keys(SPHERE_NODES).forEach(id=>{
      const def = SPHERE_NODES[id];
      const pos = sphereNodePixelPos(id);
      const unlocked = sphereUnlocked(id);
      const can = sphereCanUnlock(id);
      const sel = sphereSelectedNode===id;
      nodesHtml += `<div class="sphere-node ${unlocked?'unlocked':''} ${can?'can-unlock':''} ${sel?'selected':''} ${id==='root'?'root-node':''}"
        data-sphere-node="${id}" title="${def.name}" style="left:${pos.x}px; top:${pos.y}px;">${def.icon}</div>`;
    });
    html += `<div class="sphere-board"><div class="sphere-board-canvas" style="width:${canvasPx}px; height:${canvasPx}px;">${svg}${nodesHtml}</div></div>`;

    const selDef = SPHERE_NODES[sphereSelectedNode];
    const selUnlocked = sphereUnlocked(sphereSelectedNode);
    const selCan = sphereCanUnlock(sphereSelectedNode);
    html += `<div class="sphere-detail">
      <div class="sphere-detail-head">${selDef.icon} <b>${selDef.name}</b>
        <span class="sphere-detail-status">${selUnlocked ? '解放済み' : `必要 ${selDef.cost}pt`}</span></div>
      <div class="sphere-detail-desc">${selDef.desc}</div>
      ${(!selUnlocked && sphereSelectedNode!=='root') ? `<button type="button" class="sphere-unlock-btn" id="sphere-unlock-btn" ${selCan?'':'disabled'}>解放する</button>` : ''}
    </div>`;

    panel.innerHTML = html;
    const board = panel.querySelector('.sphere-board');
    const focusId = sphereFocusNode; sphereFocusNode = null;
    if(board){
      if(focusId && board.clientWidth > 0){
        // ズーム変更・キーボード/パッドでの選択移動の直後: そのノードが
        // 画面中央に来るよう明示的にスクロールする(前回位置の復元より優先)
        const p = sphereNodePixelPos(focusId);
        board.scrollLeft = p.x - board.clientWidth/2;
        board.scrollTop = p.y - board.clientHeight/2;
        sphereBoardCentered = true;
      } else if(!sphereBoardCentered && board.clientWidth > 0){
        // タブが実際に表示され、有効なサイズが取れた最初の回だけ、
        // rootが盤面の中央に来るようスクロール位置を合わせる
        board.scrollLeft = sphereCenterPx() - board.clientWidth/2;
        board.scrollTop = sphereCenterPx() - board.clientHeight/2;
        sphereBoardCentered = true;
      } else if(sphereBoardCentered){
        board.scrollTop = prevScrollTop || 0;
        board.scrollLeft = prevScrollLeft || 0;
      }
      // まだ一度も表示されていない(clientWidth===0のまま)場合は何もしない。
      // タブが開かれてこの関数が再度呼ばれた時に、上のif分岐で中央寄せされる
      bindSphereBoardDrag(board);
    }
    // ドラッグでパンした後のクリックがノード選択として暴発しないよう、
    // 実際に動いた回だけこのフラグでノードのclickハンドラを無効化する
    panel.querySelectorAll('[data-sphere-node]').forEach(elm=>{
      elm.addEventListener('click', ()=>{
        if(sphereBoardDragMoved) return;
        sphereSelectedNode = elm.dataset.sphereNode; renderSpherePanel();
      });
    });
    const zoomOutBtn = panel.querySelector('#sphere-zoom-out');
    if(zoomOutBtn) zoomOutBtn.addEventListener('click', ()=> sphereZoomBy(1/1.2));
    const zoomInBtn = panel.querySelector('#sphere-zoom-in');
    if(zoomInBtn) zoomInBtn.addEventListener('click', ()=> sphereZoomBy(1.2));
    const unlockBtn = panel.querySelector('#sphere-unlock-btn');
    if(unlockBtn) unlockBtn.addEventListener('click', ()=>{
      if(unlockSphereNode(sphereSelectedNode)) refreshAppraisal();
    });
    const respecBtn = panel.querySelector('#sphere-respec-btn');
    if(respecBtn) respecBtn.addEventListener('click', ()=>{
      askConfirm('スフィア盤のリセット',
        `解放済みの全マスを未解放に戻し、使ったptを全額返す。<br>費用: 🪙${sphereRespecCost()}<br><br>この操作は元に戻せない。よろしいか?`,
        ()=>{ if(respecSphere()) refreshAppraisal(); });
    });
  }

  /* =========================================================
     スキルタブ: 「パッシブ/スキル1/スキル2/スキル3/必殺技」の5つを
     横並びのサブタブにして、タップした1つだけの中身を表示する。
     以前は全部を1本の縦リストに並べていて画面が縦長すぎたため、
     カテゴリごとに切り分けて直感的に付け替えられるようにした。
  ========================================================= */
  const SKILL_SUBTABS = [
    {key:'passive', label:'パッシブ'},
    {key:'skill1',  label:'スキル1'},
    {key:'skill2',  label:'スキル2'},
    {key:'skill3',  label:'スキル3'},
    {key:'ult',     label:'必殺技'},
  ];
  let skillSubTab = 'skill1';

  /* ---- 付け替えていい瞬間か(全体基本仕様 §19) ----
     探索中は可、戦闘体勢・会話・演出・ボス戦中は不可。判定そのものは
     core/chapter1-skills.js にあり、ここは state を詰めて渡すだけ。

     この画面は酒場の鍛冶士の前で開く(以前は洋館の大広間の休憩ポイントからも開いた。
     ENEMY-VISUAL-002 で撤去)。「戦闘中は組み替えられない」は念のための守り。戦闘体勢の判定は
     state.combatStanceT(core/combat-stance.js)をそのまま使っていて、
     新しい戦闘状態フラグは足していない。 */
  function loadoutLockState(){
    return loadoutChangeState({
      started:        state.started,
      dialogueActive: state.dialogueActive,
      bossActive:     enemies.some(e=> e.isBoss && e.triggered && e.hp > 0),
      combatStanceT:  state.combatStanceT,
      swinging:       state.swinging,
      executeT:       state.executeT,
    });
  }

  /* パッシブ(能力の強化)とスキル3(ボス撃破の報酬)は旧ハクスラ系。
     Chapter 1 の本編では出さない(WORK 12.1) */
  const LEGACY_SKILL_SUBTABS = ['passive', 'skill3'];
  function skillSubTabAvailable(key){ return legacyGrowth() || LEGACY_SKILL_SUBTABS.indexOf(key) < 0; }

  function renderSkillPanel(){
    const panel = document.getElementById('ap-panel-skill');
    const variants = getChargeVariants();
    const lock = loadoutLockState();
    if(!skillSubTabAvailable(skillSubTab)) skillSubTab = 'skill1';

    let html = '<div class="skill-subtabs">';
    SKILL_SUBTABS.filter(t=> skillSubTabAvailable(t.key)).forEach(t=>{
      html += `<div class="skill-subtab ${skillSubTab===t.key?'active':''}" data-skill-subtab="${t.key}">${t.label}</div>`;
    });
    html += '</div><div class="skill-subtab-body">';
    if(!lock.allowed && lock.reason !== 'notStarted'){
      html += `<div class="gear-empty-note">🔒 ${lock.message}</div>`;
    }

    if(skillSubTab==='passive'){
      // ---- ability ranks -----------------------------------------------
      html += '<div class="ap-charge-title">能力の強化' +
        (state.freeRanks>0 ? ' <span style="color:#ffd27a">(習得の証 ' + state.freeRanks + ')</span>' : '') +
        '</div><div class="ap-rank-list">';
      ABILITY_DEFS.forEach(a=>{
        const r = rankOf(a.key);
        const maxed = r >= MAX_RANK;
        const cost = maxed ? '-' : (state.freeRanks>0 ? '証 x1' : '💎' + RANK_GEM_COST[r]);
        const can = canRankUp(a.key);
        html += `<div class="ap-rank-row">
          <span class="ap-rank-icon">${a.icon}</span>
          <span class="ap-rank-name">${a.label}<br><span class="ap-rank-note">${a.note}</span></span>
          <span class="ap-rank-pips">${'★'.repeat(r)}${'☆'.repeat(MAX_RANK-r)}</span>
          <button type="button" class="ap-rank-btn" data-rank="${a.key}"
            ${(maxed || !can) ? 'disabled' : ''}>${maxed ? '極' : cost}</button>
        </div>`;
      });
      html += '</div>';

      SKILL_DEFS.forEach(sk=>{
        const lvl = state.skills[sk.key];
        html += `<div class="ap-skill-row"><div class="ap-skill-info">
          <div class="ap-skill-name">${sk.name} <span class="ap-skill-lv">Lv.${lvl}/${sk.max}</span></div>
          <div class="ap-skill-desc">${sk.desc}</div>
        </div>`;
        if(lvl>=sk.max){
          html += `<div class="ap-maxed-small">MAX</div></div>`;
        } else {
          const cost = sk.costs[lvl];
          const can = state.inventory.gem>=cost;
          html += `<button type="button" class="ap-skill-btn" data-skill="${sk.key}" ${can?'':'disabled'}>💎${cost}</button></div>`;
        }
      });

      // ボス由来のパッシブ(ボス能力/常時発動パッシブ)。スキル3(能動)は
      // 別サブタブへ。以前は装備品タブに混ざっていたが、「装備品タブは
      // 装備品だけに」という整理でこちらへ移した
      const bossLearned = state.learnedBossAbilities || [];
      const bossLearnedPassive = state.learnedBossSkills || [];
      if(bossLearned.length > 0){
        const equipped = state.equippedBossAbilities || [];
        html += `<div class="boss-ability-row">
          <div class="gear-slot-label">👑 ボス能力 <span class="boss-ability-slots">(${equipped.length}/${BOSS_ABILITY_SLOTS} 装着中)</span></div>
          <div class="boss-ability-list">`;
        bossLearned.forEach(key=>{
          const def = BOSS_ABILITIES[key];
          if(!def) return;
          const isEq = equipped.includes(key);
          html += `<div class="boss-ability-item ${isEq?'equipped':''}" data-boss-ability="${key}">
            <div class="boss-ability-icon">${def.icon}</div>
            <div class="boss-ability-info">
              <div class="boss-ability-name">${def.name}</div>
              <div class="boss-ability-desc">${def.desc}</div>
            </div>
            <div class="boss-ability-toggle">${isEq?'装着中':'装着する'}</div>
          </div>`;
        });
        html += '</div></div>';
      }
      if(bossLearnedPassive.length > 0){
        html += `<div class="boss-ability-row">
          <div class="gear-slot-label">🎯 常時発動パッシブ <span class="boss-ability-slots">(${bossLearnedPassive.length}個・すべて常時有効)</span></div>
          <div class="boss-ability-list">`;
        bossLearnedPassive.forEach(key=>{
          const def = BOSS_SKILLS[key];
          if(!def) return;
          html += `<div class="boss-ability-item equipped">
            <div class="boss-ability-icon">${def.icon}</div>
            <div class="boss-ability-info">
              <div class="boss-ability-name">${def.name}</div>
              <div class="boss-ability-desc">${def.desc}</div>
            </div>
            <div class="boss-ability-toggle">常時発動</div>
          </div>`;
        });
        html += '</div></div>';
      }
    }

    else if(skillSubTab==='skill1'){
      // 第一章(本編)の Skill 1 は固定(PROGRESSION-005)。Skill 2・必殺技の「固定」と同じ見せ方
      const skill1Locked = !legacyGrowth();
      html += `<div class="ap-charge-title">スキル(専用ボタン・${skill1Locked?'固定':'付け替え可能'})</div><div class="ap-charge-variants">`;
      /* 'dash' は STEP 3-A.2 で通常攻撃入力(攻撃ボタン長押しの溜め技)から
         切り離し、他のバリアントと並ぶ選択肢にした。以前ここにあった
         「溜め技(攻撃ボタン長押し・固定)」の固定カードは、指す先の入力が
         無くなったので削除してある。

         新技(unlockKey:'skill1Alt'付き)は、スフィア盤「新技の会得」で
         解放するまでは一覧に出さない。unlockKey:'job'付き(上位職専用)は
         転身(state.job)するまで一覧に出さない */
      ['dash','retreat','phantom','spin','barrier'].concat(Object.keys(variants).filter(k=> variants[k].unlockKey==='skill1Alt' || variants[k].unlockKey==='job')).forEach(key=>{
        const v = variants[key];
        if(!v) return;   // その職に無いもの(幻影歩法は魔法使いだけ)は並べない
        if(!skill1VariantUsable(v)) return;
        const active = activeSkill1Variant() === v;
        html += `<div class="ap-charge-card ${active?'active':''}" ${skill1Locked?'style="cursor:default;"':`data-variant="${key}"`}>
          <div class="ap-charge-icon">${v.icon}</div>
          <div class="ap-charge-name">${v.name}</div>
          <div class="ap-charge-desc">${v.desc}</div>
        </div>`;
      });
      html += '</div>';
    }

    else if(skillSubTab==='skill2'){
      /* Chapter 1 は Skill 1 だけで始まる。まだ閃いていない間は選択肢も
         出さない ―― 「そのうち手に入る枠」を先に見せない(全体基本仕様 §18) */
      if(!hasSkill2(state)){
        html += '<div class="gear-empty-note">まだ二つめの戦い方を持っていない。' +
                'ダンジョンでの出来事が、それを教えてくれる。</div>';
        html += '</div>';
        panel.innerHTML = html;
        bindSkillPanelHandlers(panel);
        return;
      }
      /* default は defaultSkill2Def が決める ―― 剣士は Chapter 1 の
         閃きで手に入る崩し斬り(D-04)。ここで SKILL2_BY_CLASS を直接
         引くと、実際に振る技と画面に出る技が食い違う */
      const skill2Alt = skill2AltAvailable();
      const skill2Options = skill2Alt
        ? [['default', defaultSkill2Def(rigKeyOf(state.classDef))], ['alt', SKILL2_ALT_BY_CLASS[rigKeyOf(state.classDef)]]]
        : [['default', defaultSkill2Def(rigKeyOf(state.classDef))]];
      html += `<div class="ap-charge-title">スキル2(専用ボタン2・${skill2Alt?'付け替え可能':'固定'})</div><div class="ap-charge-variants">`;
      skill2Options.forEach(([choiceKey, def])=>{
        if(!def) return;
        const active = (skill2Alt ? (state.skill2Choice||'default') : 'default')===choiceKey;
        const clickable = skill2Alt;
        html += `<div class="ap-charge-card ${active?'active':''}" ${clickable?`data-skill2-choice="${choiceKey}"`:'style="cursor:default;"'}>
          <div class="ap-charge-icon">${def.icon}</div>
          <div class="ap-charge-name">${def.name}</div>
          <div class="ap-charge-desc">${def.desc}${def.cd?'(再使用'+def.cd+'秒)':''}</div>
        </div>`;
      });
      html += '</div>';
    }

    else if(skillSubTab==='skill3'){
      // スキル3: ボス能力と違い同時に1つまでしか装着できないので、タップで
      // 選び直す(既に装着中のものをタップすると外す)単一選択の一覧にしてある
      const bossLearnedActive = state.learnedBossActiveSkills || [];
      if(bossLearnedActive.length > 0){
        const equippedActive = state.equippedBossActiveSkill;
        html += `<div class="ap-charge-title">スキル3(ボスから習得した能動技・付け替え可能)</div>
          <div class="boss-ability-row"><div class="boss-ability-list">`;
        bossLearnedActive.forEach(key=>{
          const def = BOSS_ACTIVE_SKILLS[key];
          if(!def) return;
          const isEq = equippedActive===key;
          html += `<div class="boss-ability-item ${isEq?'equipped':''}" data-boss-active-skill="${key}">
            <div class="boss-ability-icon">${def.icon}</div>
            <div class="boss-ability-info">
              <div class="boss-ability-name">${def.name}</div>
              <div class="boss-ability-desc">${def.desc}(再使用${def.cd}秒)</div>
            </div>
            <div class="boss-ability-toggle">${isEq?'装着中':'装着する'}</div>
          </div>`;
        });
        html += '</div></div>';
      } else {
        html += '<div class="gear-empty-note">まだボスからスキル3を習得していない。ボス撃破報酬で入手できる。</div>';
      }
    }

    else if(skillSubTab==='ult'){
      const clsKey = state.classDef.key;
      const upperJob = upperJobFor(clsKey);
      const jobUltActive = !!(state.job && upperJob && upperJob.key===state.job && JOB_ULT_BY_JOB[state.job]);
      if(jobUltActive){
        // 上位職専用の必殺技は転身の到達点そのものなので、スフィア盤の
        // alt選択肢とは違い選び直せない(recomputeStatsで常に最優先される)
        const def = JOB_ULT_BY_JOB[state.job];
        html += `<div class="ap-charge-title">必殺技(転身により固定)</div><div class="ap-charge-variants">
          <div class="ap-charge-card active" style="cursor:default;">
            <div class="ap-charge-icon">${def.icon}</div>
            <div class="ap-charge-name">${def.name}</div>
            <div class="ap-charge-desc">威力倍率 x${state.classDef.ult.mult.toFixed(2)}${def.radial?'・全方位':''}${def.drawShot?`・長押しで引き絞り、離すと直線を貫く(引き切ると ${def.aimDmgMul} 倍)`:''}${def.executeMul?'・瀕死の敵に特大ダメージ':''}</div>
          </div>
        </div>`;
      } else {
        const ultAlt = ultAltAvailable();
        const ultOptions = ultAlt
          ? [['default', CLASSES[clsKey].ult], ['alt', ULT_ALT_BY_CLASS[clsKey]]]
          : [['default', CLASSES[clsKey].ult]];
        html += `<div class="ap-charge-title">必殺技(専用ゲージ・${ultAlt?'付け替え可能':'固定'})</div><div class="ap-charge-variants">`;
        ultOptions.forEach(([choiceKey, def])=>{
          if(!def) return;
          const active = (ultAlt ? (state.ultChoice||'default') : 'default')===choiceKey;
          // 表示中の威力倍率は「今選ばれている方」に限りstate.classDef.ult
          // (スフィア等の倍率込み)を使い、選ばれていない方は素の値を出す
          const shownMult = active ? state.classDef.ult.mult : def.mult;
          const clickable = ultAlt;
          html += `<div class="ap-charge-card ${active?'active':''}" ${clickable?`data-ult-choice="${choiceKey}"`:'style="cursor:default;"'}>
            <div class="ap-charge-icon">${def.icon}</div>
            <div class="ap-charge-name">${def.name}</div>
            <div class="ap-charge-desc">威力倍率 x${shownMult.toFixed(2)}${def.radial?'・全方位':''}${def.drawShot?`・長押しで引き絞り、離すと直線を貫く(引き切ると ${def.aimDmgMul} 倍)`:''}${def.executeMul?'・瀕死の敵に特大ダメージ':''}</div>
          </div>`;
        });
        html += '</div>';
      }
    }

    html += '</div>';
    panel.innerHTML = html;
    bindSkillPanelHandlers(panel);
  }

  /* 付け替え系のクリックだけ、押された瞬間にもう一度 loadoutLockState() を
     見る ―― 画面を開いたまま敵に見つかった、という間に合わないケースを
     描画時の判定だけに任せないため。購入・ランク上げは「装備の組み替え」
     ではないので、この鍵は掛からない(既存の挙動のまま) */
  function bindSkillPanelHandlers(panel){
    const changeLoadout = (apply)=>{
      const lock = loadoutLockState();
      if(!lock.allowed){ sfx('deny'); spawnToast('🔒 ' + lock.message); renderSkillPanel(); return; }
      apply();
    };
    panel.querySelectorAll('[data-skill-subtab]').forEach(tab=>{
      tab.addEventListener('click', ()=>{ skillSubTab = tab.dataset.skillSubtab; renderSkillPanel(); });
    });
    panel.querySelectorAll('[data-boss-ability]').forEach(row=>{
      row.addEventListener('click', ()=> changeLoadout(()=>{ toggleEquippedBossAbility(row.dataset.bossAbility); refreshAppraisal(); }));
    });
    panel.querySelectorAll('[data-boss-active-skill]').forEach(row=>{
      row.addEventListener('click', ()=> changeLoadout(()=>{ setEquippedBossActiveSkill(row.dataset.bossActiveSkill); refreshAppraisal(); }));
    });
    panel.querySelectorAll('[data-rank]').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        if(rankUpAbility(btn.dataset.rank)) refreshAppraisal();
        else sfx('deny');
      });
    });
    panel.querySelectorAll('.ap-charge-card[data-variant]').forEach(card=>{
      card.addEventListener('click', ()=> changeLoadout(()=>{
        state.skillChoice = card.dataset.variant;
        updateSkillButtonIcon();
        renderSkillPanel();
      }));
    });
    panel.querySelectorAll('.ap-charge-card[data-skill2-choice]').forEach(card=>{
      card.addEventListener('click', ()=> changeLoadout(()=>{
        state.skill2Choice = card.dataset.skill2Choice;
        recomputeStats();
        renderSkillPanel();
      }));
    });
    panel.querySelectorAll('.ap-charge-card[data-ult-choice]').forEach(card=>{
      card.addEventListener('click', ()=> changeLoadout(()=>{
        state.ultChoice = card.dataset.ultChoice;
        recomputeStats();
        renderSkillPanel();
      }));
    });
    panel.querySelectorAll('.ap-skill-btn').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        const key = btn.dataset.skill;
        const sk = SKILL_DEFS.find(s=>s.key===key);
        const cost = sk.costs[state.skills[key]];
        if(state.inventory.gem<cost) return;
        state.inventory.gem -= cost;
        state.skills[key]++;
        if(key==='companion' && state.skills.companion>=1 && !companion){
          companion = buildCompanion();
          companion.pos.copy(state.pos).add(new THREE.Vector3(-1.6,0,1.2));
          spawnToast('🧝 仲間が旅に加わった!');
        }
        recomputeStats();
        refreshAppraisal();
      });
    });
  }

  const SHOP_ITEMS = [
    {key:'potionBuy', name:'薬草', icon:'🧪', desc:'所持品に追加(後でいつでも使える)', cost:15},
    {key:'etherBuy',  name:'魔力の雫', icon:'🔷', desc:'MPを全回復', cost:20},
    {key:'fullHeal',  name:'宿の一夜', icon:'🛏️', desc:'HP・MPを全回復', cost:45},
  ];

  function renderShopPanel(){
    const panel = document.getElementById('ap-panel-shop');
    if(!apTabAvailable('shop')){ panel.innerHTML = ''; return; }   // 第一章は購入なし(HD-3)
    let html = '';
    SHOP_ITEMS.forEach(it=>{
      const can = state.inventory.gold>=it.cost;
      html += `<div class="ap-skill-row"><div class="ap-skill-info">
        <div class="ap-skill-name">${it.icon} ${it.name}</div>
        <div class="ap-skill-desc">${it.desc}</div>
      </div>
      <button type="button" class="ap-skill-btn" data-shop="${it.key}" ${can?'':'disabled'}>🪙${it.cost}</button></div>`;
    });
    panel.innerHTML = html;
    panel.querySelectorAll('[data-shop]').forEach(btn=>{
      btn.addEventListener('click', ()=>{
        if(!apTabAvailable('shop')) return;   // 押された瞬間にも同じ判定(HD-3)
        const it = SHOP_ITEMS.find(i=>i.key===btn.dataset.shop);
        if(state.inventory.gold<it.cost) return;
        state.inventory.gold -= it.cost;
        if(it.key==='potionBuy'){
          state.inventory.potion = (state.inventory.potion||0) + 1;
          const chip = document.getElementById('loot-potion');
          if(chip) chip.textContent = state.inventory.potion;
        }
        else if(it.key==='etherBuy'){ state.mp = state.maxMp; }
        else if(it.key==='fullHeal'){ state.hp = state.maxHp; state.mp = state.maxMp; }
        refreshAppraisal();
      });
    });
  }

  document.querySelectorAll('.ap-tab').forEach(tab=>{
    tab.addEventListener('click', ()=>{
      document.querySelectorAll('.ap-tab').forEach(t=>t.classList.remove('active'));
      tab.classList.add('active');
      ['gear','stat','skill','sphere','shop'].forEach(name=>{
        // '' = CSS の既定の display に戻す(装備品タブは一覧だけをスクロールさせる flex。UI-002-F)
        document.getElementById('ap-panel-'+name).style.display = (name===tab.dataset.tab) ? '' : 'none';
      });
      if(tab.dataset.tab==='sphere') renderSpherePanel();
    });
  });

  document.querySelectorAll('[data-apstat]').forEach(btn=>{
    const stat = btn.dataset.apstat;
    const isPlus = btn.classList.contains('plus');
    bindRepeatButton(btn, ()=>{
      const remaining = diceTotal - allocPointsSpent(allocDraft);
      if(isPlus){
        if(remaining<=0) return false;
        allocDraft[stat]++;
      } else {
        // never below what has already been committed
        if(allocDraft[stat] <= 0) return false;
        allocDraft[stat]--;
      }
      refreshAppraisal();
      return true;
    });
  });

  document.getElementById('ap-apply-btn').addEventListener('click', ()=>{
    commitAllocDraft();
    recomputeStats();
    refreshAppraisal();
    spawnLog('✅ ステータスを反映した');
  });

  function closeAppraisal(){
    if(allocDraftDirty()){
      askConfirm('未反映のポイント',
        'ステータスの割り振りがまだ反映されていません。<br>反映して閉じますか?',
        ()=>{ commitAllocDraft(); recomputeStats(); setOverlay('none'); },
        {okLabel:'反映して閉じる', cancelLabel:'戻る'});
      return;
    }
    setOverlay('none');
  }
  document.getElementById('appraisal-close-btn').addEventListener('click', closeAppraisal);

  document.getElementById('confirm-ok').addEventListener('click', ()=>{ sfx('ui'); closeConfirm(true); });
  document.getElementById('confirm-cancel').addEventListener('click', ()=>{ sfx('ui'); closeConfirm(false); });

  /* =========================================================
