# Golden Sample 来源映射（SOURCE_MAP）

> 目的：证明 `golden_sample/contract.json` 的每一项都能追溯到源，或明确标注为“派生/测试夹具”，不补造未确定的正式设计。
> 基线版本：契约 v0.1.0（冻结候选）· 2026-12-04

## 1. 源文件与哈希

| 代号 | 路径 | SHA-256 | 用途 |
|---|---|---|---|
| S1 | `C:\Users\93716\Desktop\CA设定集.xlsx` | `b5729d9f3fe8ead6440d256588ab79abc532e9f3a0031a7fc3e4a347219a190e` | 角色、职业、武器、六维、世界观 |
| S2 | `C:\Users\93716\Desktop\CA怪物.txt` | `341160d9a97212d533d9eaf5f0995245613a89c234b90ee42b6af8cdf6e8fc0a` | 怪物档位与描述 |
| S3 | `C:\Users\93716\Desktop\CA祭坛和宝箱.txt` | `7001c2e445ae30d9cd6faadb52ae6399dd8cbd3ee0cfc4076dc85fbac822d5ca` | 宝箱分级、祭坛 4 档与规则 |

- `meta.source_snapshot_hash` 当前填写的是 **S1 的 SHA-256**；S2/S3 的哈希见上表（已知限制，见字段说明 §9）。
- `meta.source` 记录三份源的名称；`meta.exported_at` 为样本生成时间。

## 2. 角色

### 2.1 `characters[0]` = `canyue`（残月）

源：S1「主面板」第 11 行表头、第 12 行数据。

| 字段 | 样本值 | 来源/处理 |
|---|---|---|
| `id` | `canyue` | 派生：ASCII slug，非源字段 |
| `display_name` | 残月 | S1 主面板 B12 |
| `class_id` | `warrior` | 派生自 F12「战士」的 slug |
| `role` | `melee_dps` | 派生自 G12「物理 / 近战 / 输出」的枚举映射 |
| `weapon_type` | `blade` | 派生自 H12「近战兵器」的类型映射（见 §6）；非源原值 |
| `artifact_id` | `xinyue` | S1 主面板 I12「新月」→ 引用 `weapons[xinyue]` |
| `stats.*` | 全 `null` | S1 主面板六维列（N–S：力量/体质/智力/迅捷/感知/神眷）在角色行均填「-」，按空值规则记 `null`（未定） |
| `traits` | `["冒险家（经验 +10%）"]` | S1 主面板 L12「冒险家：提高10%获得的经验值。」的压缩表述，语义未改 |

说明：源行还有 C12 名号英文（`Waning Moon`）与 K12 双语中文介绍；本样本**未承载**（可选字段省略），不是“源为空”。

### 2.2 `characters[1]` = `wujiaoniao`（无脚鸟）

源：S1「主面板」第 13 行。

| 字段 | 样本值 | 来源/处理 |
|---|---|---|
| `id` | `wujiaoniao` | 派生 slug |
| `display_name` | 无脚鸟 | S1 主面板 B13 |
| `class_id` | `ranger` | 派生自 F13「游侠」 |
| `role` | `ranged_dps` | 派生自 G13「物理 / 远程 / 输出」 |
| `weapon_type` | `bow` | 派生自 H13「远程兵器」 |
| `artifact_id` | `null` | S1 主面板 I13 为「-」→ 未定/无专属神器，按“必需但可空”记 `null` |
| `stats.*` | 全 `null` | 六维列「-」，未定 |
| `traits` | `["先机（战斗开始必定先攻）"]` | S1 主面板 L13「先机：进入战斗必定[先攻]」 |

## 3. 职业

`classes.warrior` / `classes.ranger`：S1 主面板 F12/F13 的职业名 + 角色行 H 列的武器类型归纳。**属于派生**（设定集没有独立“职业表”）；`weapon_types` 由角色武器类型反推，待职业设计正式化后替换。

## 4. 武器

`weapons[0]` = `xinyue`（新月）：S1「武器大全」第 11 行表头、第 13 行数据。

| 字段 | 样本值 | 来源/处理 |
|---|---|---|
| `display_name` | 新月 | S1 武器大全 B13 |
| `quality` | `artifact` | S1 武器大全 C13「神器」→ 枚举 `artifact` |
| `slot` | `weapon` | 契约固定值（语义校验要求） |
| `weapon_type` | `blade` | S1 武器大全 E13 为「专属」，非 5 类之一；按持有者残月的 H12「近战兵器」**推断为 blade**，待确认 |
| `effects` | `[]` | S1 武器大全 S13 效果列为空；神器效果未写，空数组=未定 |
| `source` | 文本 | 追溯说明，非设计字段 |

## 5. 怪物

### 5.1 `monsters[0]` = `shashi_ruworm`（沙噬蠕虫）

源：S2 第 4–17 行（`1. 低阶` 下第一条）。

| 字段 | 样本值 | 来源 |
|---|---|---|
| `region` | `1` | S2 第 16 行「范围【第一区域】」 |
| `difficulty_band` | `4` | S2 第 4 行「难度4分」 |
| `tier` | `normal` | S2 未标注精英/BOSS；按暂定映射（见 §7）为 normal |
| `hp_grade` / `patk_grade` / `pdef_grade` / `mdef_grade` | `1/1/1/1` | S2 第 5–8 行「极低」档位=1 |
| `affinity` | 6 元素全 0 | S2 第 9 行「亲和*0」；暗元素源未列出，按 0 补齐（设定集 7 元素，见字段说明） |
| `resistance` | 6 元素全 0 | S2 第 10 行「抗性*0%」 |
| `speed` / `accuracy` / `evasion` | `110 / 90 / 0` | S2 第 11–13 行 |
| `traits` | `[]` | S2 第 14 行「特性【无】」 |
| `drops` | `[]` | S2 第 15 行「收获【极低金币】」：金币/杂物无 item id，经济未定，不建伪 item；空数组=无具体掉落 id，不是“无收获” |
| `notes` | 文本 | S2 第 4、17 行（默认 x3、埋伏特性）的追溯备注 |

### 5.2 `monsters[1]` = `huijin_zombie`（灰烬行尸）

源：S2 第 19–32 行。`difficulty_band=6`（第 19 行）、档位 `2/2/1/1`（第 20–23 行「低/低/极低/极低」）、速度 95、命中 90、闪避 0、特性无、收获「极低金币」（同上不建 drops）。

## 6. 宝箱

`chests[0]` = `baoxiang_normal_1`：

- `tier: normal` ← S3 第 4 行「普通宝箱」；
- `fixed: false` ← S3 第 4 行「迷宫中任意位置摆放」；
- `contents: []` ← 源只给出“【各级锻造材料】【金币】【药】【卖金币的杂物】”这种**池**，未逐箱定案，也不存在 item id；空数组=未定，校验器给 `W-CHEST-EMPTY` warning；
- 其余四个宝箱等级（白银/黄金/彩虹/红色）未入样本。

## 7. 祭坛

`altars[0]` = `jitan_ren_1`（诅咒祭坛·抹名 Ren）：

- `type: ren` ← S3 第 16 行「诅咒祭坛-抹名·Ren」；
- `region: 1` ← 样本范围=第一区域（契约字段，源未写区域，样本按“第一区域 Golden Sample”选定，属测试上下文）；
- `effects_by_tier` 4 档 ← 第 16 行「金字塔能收益+(1/1/2/3)」；每档的 `effects` 原文照录（禁用图鉴/无法查看新物品/收益加成）；
- `rules` ← S3 第 25–28 行的四条解释（数量与固定位置、第 4 次满值、可绕行、一角色只能接受一种、离开结算移除）。
- 其余 8 种祭坛（断供/混沌/日蚀/执行/秩序/丰饶/晨曦/守护）未入样本。

## 8. 楼层（测试夹具，非正式关卡）

`floors[0]` = `floor_sample_1`：

| 字段 | 值 | 来源 |
|---|---|---|
| `region_id` / `floor_no` | `1 / 1` | 样本上下文（第一区域第 1 层）；S1 CA 页只给了第一区域 01–10 层的叙事，没有布局 |
| `width` / `height` | `10 / 10` | **测试夹具**，为校验行宽/坐标而设，不是正式关卡尺寸 |
| `tile_size_m` | `2.0` | 契约约定（ADR-0033 系列讨论中的 2m/格） |
| `coordinate_system` | `origin_bottom_left_x_right_z_up` | 契约冻结决定（待确认），非源 |
| `cells` | 10 行 `#` 边框 + 空地 | **测试夹具**：验证行数=height、行宽=width、字符集 |
| `entities` | start/monster/chest/altar/stairs | **测试夹具**：验证坐标、越界、墙体占位、引用；位置无设定集依据 |

## 9. 档位（1–10）对照

S2 明文标注的难度分/档位直接采用：难度分（如 4/6/10）用 `difficulty_band`；【极高/高/中/低/极低】映射 `hp_grade/patk_grade/pdef_grade/mdef_grade` 为 9/7/5/3/1（样本只用到 1 与 2 的档位，2 来自「低」）。**完整 5 档换算表尚未冻结**（见字段说明 §9）。

## 10. 怪物 tier 分类依据（待确认）

S2 仅在以下 5 处出现“精英/守卫”标注：

| 行 | 怪物 | 原文标注 | 暂定 `tier` |
|---|---|---|---|
| 91 | 无面巡夜人 | （精英） | elite |
| 144 | 深渊符文铁匠 | （精英） | elite |
| 171 | 折翼天使骸 | （精英） | elite |
| 250 | 无名刻碑者 | （高危精英） | boss |
| 276 | 不可名状之秤 | （区域顶级守卫） | boss |

其余无标注怪物暂按 `normal`；该映射待主人确认后冻结（当前样本两只均为 normal，不受影响）。
