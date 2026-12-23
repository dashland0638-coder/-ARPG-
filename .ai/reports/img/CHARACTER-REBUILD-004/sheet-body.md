# 設定画 3 の体 → ゲームの枠(B: 足の裏 0、髪の塊の上端 2.64 m)と、今の骨格との差

素体図だけの頭身(髪なし): {'front': 5.77, 'side': 5.98, 'mean': 5.88}

## 定義(DEC-059 の条件 4・5)

- 頭頂: hair mass top (row 91.5) = 2.640 m
- アホ毛の頂: row 84.0 = 2.693 m (above the height; not counted)
- 頭蓋の頂(推定): 2.602 m (upper bound; +0 / -0.033): eye line / eye_frac 0.390 (bald reference) gives 2.630 (row 93.0); on the hair panel the same fraction overshoots its hair top by 0.065 of the head, so moved down 0.028 m (thinnest hair both drawings allow)
- 顎: row 152.0 = 2.212 m

頭身: by_head_top (定義) 6.17、ahoge_counted_in 5.60、game_DEC-040 (skull) 6.68

## drawn: 頭(髪の塊の上端→顎) 0.428 m、今の 70.3 %。頭身: 髪の塊で数えて 6.17、アホ毛も頭に含めて 5.60

関節の幅: 読み ±0.024 m、写し方の検査(指先: 素体図 1.079 / 衣装の図 1.124、差 -0.045)→ 関節は ±0.045 m

| 目印 | 設定画 m | 今のゲーム m | 差 m |
|---|---|---|---|
| 顎 | 2.212 | 2.032 | 0.18 |
| 肩の関節 | 2.002 | 1.9255 | 0.076 |
| 肘 | 1.564 | 1.5078 | 0.056 |
| 手首 | 1.303 | 1.1222 | 0.181 |
| 指先 | 1.079 | None | None |
| 股関節(股下 + 0.068、ゲームの作り方) | 1.284 | 1.1572 | 0.127 |
| 股下 | 1.217 | 1.0923 | 0.125 |
| 膝 | 0.787 | 0.5823 | 0.205 |
| 足首の目盛り(靴の口。関節ではない) | 0.282 | None | None |

| 区間 | 設定画 | 今のゲーム | 比 |
|---|---|---|---|
| head (hair mass top -> chin) | 0.428 | 0.608 | 0.703 |
| neck + upper chest (chin -> shoulder joint) | 0.211 | 0.107 | 1.98 |
| torso (chin -> crotch) | 0.996 | 0.94 | 1.059 |
| thigh (hip joint -> knee) | 0.497 | 0.575 | 0.865 |
| shin (knee -> ankle pivot 0.08, kept) | 0.707 | 0.502 | 1.408 |
| upper arm (shoulder -> elbow) | 0.437 | 0.418 | 1.047 |
| forearm (elbow -> wrist) | 0.261 | 0.386 | 0.678 |
| crotch / height | 0.461 | 0.414 | 1.114 |
| knee / height | 0.298 | 0.221 | 1.352 |

幅(素体図の正面、±1 px、細い所ほど相対の誤差が大きい):

| 部位 | 設定画 m | 今のゲーム m | 比 |
|---|---|---|---|
| shoulder_outer | 0.626 | 0.7428 | 0.84 |
| waist | 0.434 | None | None |
| hip | 0.53 | 0.4576 | 1.16 |
| thigh_one | 0.241 | 0.2052 | 1.17 |
| knee_one | 0.169 | None | None |
| calf_one | 0.193 | 0.159 | 1.21 |
| ankle_one | 0.12 | None | None |
| leg_centres_at_crotch | 0.337 | 0.22 | 1.53 |
| leg_centres_at_ankle | 0.506 | 0.22 | 2.3 |
| neck | 0.12 | None | None |
| chest | 0.386 | None | None |
| arm_centres_at_shoulder | 0.542 | None | None |
| upper_arm_one | 0.108 | None | None |
| forearm_one | 0.108 | None | None |
| crotch_row_outer | 0.602 | None | None |

体の行(K1)の入力(m):

| 値 | m |
|---|---|
| stature_skull_top | 2.6017 |
| headR | 0.1947 |
| hairR | 0.233 |
| headY | 2.407 |
| chin | 2.2124 |
| collar | 2.1088 |
| belt_hipY | 1.5727 |
| waist_narrow | 1.6642 |
| shoulder_joint | 2.0015 |
| elbow | 1.5642 |
| wrist | 1.3028 |
| hip_joint | 1.2844 |
| crotch | 1.2168 |
| knee | 0.7871 |
| chest_half | 0.1928 |
| shoulder_joint_x | 0.2711 |
| upper_r | 0.0542 |
| forearm_r | 0.0542 |
| neck_r | 0.0602 |
| pelvis_half_visible | 0.3012 |
| thigh_r | 0.1205 |
| calf_r | 0.0964 |
| stanceW | 0.1687 |

