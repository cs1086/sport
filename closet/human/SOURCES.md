# 真人模組的素材來源

這個資料夾由 `scripts/human` 離線烘焙，遊戲只載入本機檔案。

| 檔案 | 來源 | 授權 |
| --- | --- | --- |
| `m.json`、`f.json` 的身體、骨架權重、眨眼與體型 | MakeHuman 系統素材，取自 Kasper Olesen 的 [CharacterCreator 輸出](https://github.com/kblood/CharacterCreator/tree/e41b9b4368fe923ea2d83e4e635b898ce233d815/output) | CC0 1.0（[說明](https://github.com/kblood/CharacterCreator/blob/e41b9b4368fe923ea2d83e4e635b898ce233d815/LICENSE-NOTES.md)） |
| `skin.webp`、`skin-n.webp`、`eye.webp`、`teeth.webp`、`hair-ponytail01.webp`、`hair-long01.webp`、`hair-bob02.webp` | 同上 | CC0 1.0 |
| `hair-f0`、`f2`、`f3`、`f5` 的髮型底模 | 同上，修剪後重新綁到骨架 | CC0 1.0 |
| `m.json`、`f.json` 的臉部雕形 | 貓哥群俠傳的人物模組 | 專案原創 |
| `face-m.webp` | 貓哥群俠傳用 ImageGen 製作的原創臉部圖集 | 專案原創 |
| `face-f.webp`、`f.json` 的臉型微調 | 用 ImageGen 製作的虛構人物參考照，由 `scripts/human/female.py` 轉成貼圖，沒有使用真實人物的長相 | 專案原創 |
| `m.json` 的頭、`face/hero-m.webp`、`face/hero-m-fine.webp` | 用圖片生成工具製作的五張虛構人物參考照，由 `scripts/human/face/hero.py` 和 `bake.py` 對出臉型、轉成貼圖；耳朵的範圍取自 MakeHuman 的臉型資料。沒有使用真實人物的長相 | 專案原創，臉型資料 CC0 1.0 |
| `hair-strands.webp`、`hair-strands-m.webp` 和其他髮型（包括男生全部髮型） | `strands.mjs`、`strands.py` 產生 | 專案原創 |
| `folds.webp`、`folds.json` | `drape.mjs` 用布料模擬算出皺褶 | 專案原創 |
| `squad.json` | 上述身體穿上本專案的球隊制服，由 `squad.mjs` 合併減面 | 專案原創，身體 CC0 1.0 |
| `face/head.json`、`face/*.json` 的臉型 | 上述身體的頭，加上 [MakeHuman](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482) 的臉型資料，由 `scripts/human/face` 對照參考照調整 | CC0 1.0 |
| `face/solar-*.webp` | 依棒球原有的虛構球員頭像，用 ImageGen 製作參考照後轉成貼圖，沒有使用真實球員的長相 | 專案原創 |
| `face/pores.webp` | `scripts/human/face/bake.py` 產生 | 專案原創 |

其他電腦球員和裁判的臉是棒球原有的 ImageGen 圖集，列在棒球的美術來源。
