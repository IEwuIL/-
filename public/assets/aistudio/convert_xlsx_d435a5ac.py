#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
CA 设定集 → 契约 JSON 转换器 v0.1（第一阶段）

覆盖（严格按本阶段范围）：
    characters  角色     ← CA设定集.xlsx / 主面板（B12 起）
    classes     职业     ← 由角色行的「职业/定位/武器类型」归纳（满足外键）
    monsters    怪物     ← CA怪物.txt
    chests      宝箱     ← CA祭坛和宝箱.txt（5 档）
    altars      祭坛     ← CA祭坛和宝箱.txt（9 种，固定 4 档）
    weapons     神器武器 ← 仅转换被角色 artifact_id 引用的行（满足外键）

约束：
    - 不补造：源里没有/写“-”的，按契约空值规则用 null 或省略；无法确定的记录跳过并写进报告。
    - 怪物 tier：只有明确标注“（精英）”才映射为 elite；其余（无标注 / 高危精英 / 区域顶级守卫）一律 null。
    - 不转换测试夹具（golden_sample 里的楼层/遭遇不属于本转换器输出）。
    - 输出后调用现有 validate_contract.py 校验。

用法（需带 openpyxl 的内置 Python）：
    python convert_xlsx.py \
        --xlsx "C:\\Users\\93716\\Desktop\\CA设定集.xlsx" \
        --monster-txt "C:\\Users\\93716\\Desktop\\CA怪物.txt" \
        --altar-txt "C:\\Users\\93716\\Desktop\\CA祭坛和宝箱.txt" \
        --out  converted/contract_from_source.json \
        --report converted/转换报告.json
"""

import argparse
import hashlib
import json
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parent
sys.path.insert(0, str(ROOT))
import validate_contract as V  # noqa: E402

TZ = timezone(timedelta(hours=8))
SCHEMA_VERSION = "0.1.1"
PROJECT_ID = "clthulhu-abyss"

ELEMENT_ICONS = {
    "🔥": "fire",
    "❄": "ice",
    "⚡": "thunder",
    "🌪": "wind",
    "☀": "light",
    "☪": "dark",
    "🌍": "earth",
    "🪨": "earth",
}

# ---- 稳定 ID 映射（人工确认，避免音译/顺序漂移） ----
JOB_SLUG = {
    "战士": "warrior",
    "游侠": "ranger",
    "圣者": "saint",
    "贤者": "sage",
    "影杀": "shadowblade",
    "追猎": "hunter",
    "暗战士": "dark_warrior",
    "咒鬼": "curse_ghost",
    "骑士": "knight",
    "牧师": "priest",
}
CHAR_SLUG = {
    "残月": "canyue",
    "无脚鸟": "wujiaoniao",
    "冥眼": "mingyan",
    "泪雨": "leiyu",
    "暮色": "muse",
    "罪犬": "zuiquan",
    "无心": "wuxin",
    "枷锁": "jiasuo",
    "孤芳": "gufang",
}
ARTIFACT_SLUG = {
    "血雨": "weapon_xueyu",
    "新月": "weapon_xinyue",
    "破晓": "weapon_poxiao",
    "永恒": "weapon_yongheng",
    "沦陷": "weapon_lunxian",
}
MONSTER_SLUG = {
    "沙噬蠕虫": "mob_sand_worm",
    "灰烬行尸": "mob_ash_walker",
    "蚀刻石像鬼": "mob_etched_gargoyle",
    "低语者": "mob_whisperer",
    "盐晶巨像": "mob_salt_colossus",
    "千眼苔藓兽": "mob_thousand_eye_moss_beast",
    "无面巡夜人": "mob_faceless_night_watch",
    "裂颅祭司": "mob_skull_split_priest",
    "炉渣畸变矮人": "mob_slag_dwarf",
    "熔心铸铁傀儡": "mob_molten_heart_golem",
    "深渊符文铁匠": "mob_abyss_rune_smith",
    "黑血钻探者": "mob_black_blood_driller",
    "折翼天使骸": "mob_broken_angel_skeleton",
    "锈蚀圣殿骑士": "mob_rusted_temple_knight",
    "千面疫医": "mob_thousand_face_plague_doctor",
    "虚空狮鹫骸": "mob_void_griffin_skeleton",
    "星落畸变体": "mob_starfall_mutant",
    "缝合圣骸": "mob_stitched_relic",
    "无名刻碑者": "mob_nameless_inscriber",
    "深渊测绘者": "mob_abyss_surveyor",
    "不可名状之秤": "mob_unnamable_scale",
}

# 定位文本 → 契约 role 枚举（枚举只有 7 个，物理/魔法控场统一为 control）
ROLE_MAP = {
    "物理 / 近战 / 输出": "melee_dps",
    "物理 / 远程 / 输出": "ranged_dps",
    "魔法 / 近战 / 输出": "magic_melee",
    "魔法 / 远程 / 输出": "magic_ranged",
    "物理 / 近战 / 控场": "control",
    "物理 / 远程 / 控场": "control",
    "魔法 / 近战 / 控场": "control",
    "魔法 / 远程 / 控场": "control",
    "物理 / 近战 / 坦克": "tank",
    "魔法 / 远程 / 增益": "healer",
}
WEAPON_MAP = {
    "近战兵器": "blade",
    "远程兵器": "bow",
    "近战法器": "holy_weapon",
    "远程法器": "holy_tome",
}
CHEST_TIER = {
    "普通宝箱": "normal",
    "白银宝箱": "silver",
    "黄金宝箱": "gold",
    "彩虹宝箱": "rainbow",
    "红色宝箱": "red",
}
ALTAR_TYPES = {
    "诅咒祭坛": True,
    "祝福祭坛": False,
}
ALTAR_ENUM = {
    "ren": "ren", "ka": "ka", "isfet": "isfet", "apep": "apep", "texts": "texts",
    "maat": "maat", "hapi": "hapi", "khepri": "khepri", "bastet": "bastet",
}
REGION_CN = {"一": 1, "二": 2, "三": 3, "四": 4, "五": 5}


class Report:
    def __init__(self):
        self.skipped = []
        self.unmapped = []
        self.pending = []
        self.notes = []

    def skip(self, collection, name, reason, source):
        self.skipped.append({"collection": collection, "name": name,
                             "reason": reason, "source": source})

    def unmapped_field(self, collection, record_id, field, source, note=""):
        self.unmapped.append({"collection": collection, "record_id": record_id,
                              "field": field, "source": source, "note": note})

    def pend(self, collection, record_id, field, note):
        self.pending.append({"collection": collection, "record_id": record_id,
                             "field": field, "note": note})


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def cell(v):
    """去空白；'-'/None 视为无内容。"""
    if v is None:
        return None
    s = str(v).strip()
    if s in ("", "-"):
        return None
    return s


def int_or_none(v):
    s = cell(v)
    if s is None:
        return None
    m = re.search(r"-?\d+", s)
    return int(m.group(0)) if m else None


def line_no_of(lines, needle):
    for i, line in enumerate(lines, start=1):
        if needle in line:
            return i
    return None


# =====================================================================
# 角色 / 职业 / 神器武器
# =====================================================================
def load_artifact_rows(xlsx: Path):
    """读『武器大全』神器行：name -> effect 文本。"""
    wb = openpyxl.load_workbook(xlsx, data_only=True, read_only=True)
    ws = wb["武器大全"]
    rows = {}
    for r in range(12, ws.max_row + 1):
        if cell(ws.cell(r, 3).value) == "神器":
            name = cell(ws.cell(r, 2).value)
            if name:
                rows[name] = cell(ws.cell(r, 19).value)
    wb.close()
    return rows


def load_characters(xlsx: Path, rep: Report, artifact_rows):
    wb = openpyxl.load_workbook(xlsx, data_only=True, read_only=True)
    ws = wb["主面板"]
    chars, classes, weapons = [], {}, {}
    source_label = f"{xlsx.name} / 主面板"
    for r in range(12, ws.max_row + 1):
        name = cell(ws.cell(r, 2).value)
        job = cell(ws.cell(r, 6).value)
        role_txt = cell(ws.cell(r, 7).value)
        weapon_txt = cell(ws.cell(r, 8).value)
        artifact_name = cell(ws.cell(r, 9).value)

        if name is None and job is None:
            continue
        if name is None:
            # 同一角色的第二职业形态（冥眼/贤者·阿蒙霍特普）；契约是单角色单职业，跳过并登记
            rep.skip("characters", f"(第{r}行，名号'-')",
                     f"同一角色的第二职业形态（{job}），契约 character 不支持多形态，未转换",
                     f"{source_label}!B{r}")
            continue
        if name.startswith("**"):
            rep.skip("characters", name[:20], "角色总述文字，非角色行", f"{source_label}!B{r}")
            continue
        if name not in CHAR_SLUG:
            rep.skip("characters", name, "无稳定 ID 映射", f"{source_label}!B{r}")
            continue
        if job not in JOB_SLUG:
            rep.skip("characters", name, f"未知职业 {job!r}", f"{source_label}!F{r}")
            continue

        role = ROLE_MAP.get(role_txt)
        if role is None:
            rep.skip("characters", name, f"未映射定位 {role_txt!r}", f"{source_label}!G{r}")
            continue
        if role == "healer":
            rep.pend("characters", f"char_{CHAR_SLUG[name]}", "role",
                     f"源定位 {role_txt!r}（增益）无枚举，暂映射 healer，待确认")
        if role_txt and "控场" in role_txt:
            rep.unmapped_field("characters", f"char_{CHAR_SLUG[name]}", "role",
                               f"{source_label}!G{r}",
                               f"源定位 {role_txt!r} 的物理/魔法控场细分未入枚举，统一为 control")

        weapon_type = WEAPON_MAP.get(weapon_txt)
        if weapon_type is None:
            rep.skip("characters", name, f"未映射武器类型 {weapon_txt!r}", f"{source_label}!H{r}")
            continue

        stats = {}
        for idx, key in enumerate(["strength", "constitution", "intelligence",
                                   "agility", "perception", "divinity"]):
            stats[key] = int_or_none(ws.cell(r, 14 + idx).value)

        traits = []
        t = cell(ws.cell(r, 12).value)   # 特质
        if t:
            traits.append(t)
        m = cell(ws.cell(r, 13).value)   # 神意特质
        if m:
            traits.append(f"神意特质：{m}")
            if m.rstrip("：:").strip() == "" or m.endswith(("：", ":")):
                rep.pend("characters", f"char_{CHAR_SLUG[name]}", "traits",
                         f"神意特质只有一个标签（{m!r}），源未给效果描述")

        artifact_id = None
        if artifact_name:
            if artifact_name in artifact_rows:
                artifact_id = ARTIFACT_SLUG[artifact_name]
                weapons[artifact_name] = {
                    "id": artifact_id,
                    "display_name": artifact_name,
                    "quality": "artifact",
                    "slot": "weapon",
                    "weapon_type": weapon_type,
                    "effects": [],
                    "_source": f"{xlsx.name} / 武器大全（神器行）",
                }
            else:
                rep.unmapped_field("characters", f"char_{CHAR_SLUG[name]}", "artifact_id",
                                   f"{source_label}!I{r}",
                                   f"神器 {artifact_name!r} 在『武器大全』神器行中不存在，artifact_id 置 null")

        class_id = JOB_SLUG[job]
        classes.setdefault(class_id, {
            "id": class_id,
            "display_name": job,
            "role": role,
            "weapon_types": [],
        })
        if weapon_type not in classes[class_id]["weapon_types"]:
            classes[class_id]["weapon_types"].append(weapon_type)

        chars.append({
            "id": f"char_{CHAR_SLUG[name]}",
            "display_name": name,
            "class_id": class_id,
            "role": role,
            "weapon_type": weapon_type,
            "artifact_id": artifact_id,
            "stats": stats,
            "traits": traits,
            "_source": f"{source_label}!B{r}",
        })
    wb.close()
    return chars, list(classes.values()), weapons


def fill_weapon_effects(xlsx: Path, weapons: dict, rep: Report):
    """从『武器大全』补神器效果文本（只补已引用的行）。"""
    wb = openpyxl.load_workbook(xlsx, data_only=True, read_only=True)
    ws = wb["武器大全"]
    rows = {}
    for r in range(12, ws.max_row + 1):
        if cell(ws.cell(r, 3).value) == "神器":
            name = cell(ws.cell(r, 2).value)
            if name:
                rows[name] = (r, cell(ws.cell(r, 19).value))
    for name, w in weapons.items():
        if name not in rows:
            rep.unmapped_field("weapons", w["id"], "row", "武器大全", "神器行未找到，effects 留空")
            continue
        r, effect = rows[name]
        if effect:
            w["effects"] = [effect]
        else:
            w["effects"] = []
            rep.pend("weapons", w["id"], "effects", f"源行有名称但效果为空（第{r}行）")
    wb.close()


# =====================================================================
# 怪物
# =====================================================================
MONSTER_HEADER = re.compile(
    r"^(?P<name>[^\s【]+?)【默认(?P<count>[^】]+)】难度(?P<diff>\d+)分(?:（(?P<mark>[^）]+)）)?\s*$"
)
FIELD_RE = {
    "hp_grade": re.compile(r"血量【[^】]*】(\d+)"),
    "patk_grade": re.compile(r"物攻【[^】]*】(\d+)"),
    "pdef_grade": re.compile(r"物防【[^】]*】(\d+)"),
    "mdef_grade": re.compile(r"魔防【[^】]*】(\d+)"),
    "speed": re.compile(r"速度【(\d+)】"),
    "accuracy": re.compile(r"命中【(\d+)】"),
    "evasion": re.compile(r"闪避【(\d+)】"),
}


def parse_element_field(line: str, kind: str, rep: Report, rid: str):
    """解析『亲和*0【🔥】...』或『亲和【4】』；返回 (dict, note)。"""
    note = ""
    m = re.search(kind + r"\*(\d+)", line) or re.search(kind + r"【(\d+)", line)
    value = int(m.group(1)) if m else None
    icons = [e for e in re.findall(r"【([^】]+)】", line) if e in ELEMENT_ICONS]
    if value is None:
        return {}, f"{kind}数值无法解析"
    if icons:
        return {ELEMENT_ICONS[i]: value for i in icons}, ""
    note = f"{kind}{value}（源未标元素）"
    return {}, note


def parse_monsters(path: Path, rep: Report):
    text = path.read_text(encoding="utf-8")
    lines = text.splitlines()
    blocks = []
    cur = None
    for i, line in enumerate(lines, start=1):
        m = MONSTER_HEADER.match(line.strip())
        if m:
            cur = {"header": m, "line": i, "fields": []}
            blocks.append(cur)
            continue
        if cur is not None and line.strip():
            cur["fields"].append((i, line.strip()))

    monsters = []
    for blk in blocks:
        h = blk["header"]
        name = h.group("name")
        if name not in MONSTER_SLUG:
            rep.skip("monsters", name, "无稳定 ID 映射", f"{path.name}!L{blk['line']}")
            continue
        rid = MONSTER_SLUG[name]
        body = "\n".join(t for _, t in blk["fields"])
        src = f"{path.name}!L{blk['line']}"

        region = None
        region_line = next((t for _, t in blk["fields"] if t.startswith("范围【")), "")
        region_txt = re.sub(r"^范围【|】$", "", region_line).strip() if region_line else ""
        found = list(dict.fromkeys(re.findall(r"第([一二三四五])区域", region_line)))
        if len(found) == 1:
            region = REGION_CN[found[0]]
        else:
            rep.skip("monsters", name,
                     f"区域无法确定（范围：{region_txt or '未给'}）；region 必填 1–5，未猜测",
                     src)
            continue

        rec = {"id": rid, "display_name": name, "region": region,
               "difficulty_band": int(h.group("diff"))}
        for key, rx in FIELD_RE.items():
            m = rx.search(body)
            if not m:
                rep.skip("monsters", name, f"缺失字段 {key}", src)
                rec = None
                break
            rec[key] = int(m.group(1))
        if rec is None:
            continue

        mark = h.group("mark") or ""
        # tier：只有明确“（精英）”才 elite；其余特殊称谓不猜
        rec["tier"] = "elite" if mark == "精英" else None

        aff, aff_note = ({}, "")
        res, res_note = ({}, "")
        for _, t in blk["fields"]:
            if t.startswith("亲和"):
                aff, aff_note = parse_element_field(t, "亲和", rep, rid)
            elif t.startswith("抗性"):
                res, res_note = parse_element_field(t, "抗性", rep, rid)
        rec["affinity"] = aff
        rec["resistance"] = res

        traits = []
        tm = re.search(r"特性【(.*?)】", body)
        if tm and tm.group(1).strip() not in ("无", ""):
            traits.append(tm.group(1).strip())
        rec["traits"] = traits

        drops = []
        rec["drops"] = drops
        gain = next((t for _, t in blk["fields"] if t.startswith("收获【")), "")
        gain_txt = re.sub(r"^收获【|】$", "", gain).strip() if gain else ""
        region_txt = re.sub(r"^范围【|】$", "", region_line).strip() if region_line else ""
        descs = [t for _, t in blk["fields"] if t.startswith("（")]
        note_parts = [f"默认{h.group('count')}", f"难度{h.group('diff')}分"]
        if mark:
            note_parts.append(f"源标注：{mark}")
        if gain_txt:
            note_parts.append(f"收获：{gain_txt}")
        if aff_note:
            note_parts.append(aff_note)
        if res_note:
            note_parts.append(res_note)
        note_parts.append(f"范围：{region_txt}")
        note_parts.extend(descs)
        rec["notes"] = "；".join(note_parts)
        rec["_source"] = src

        if mark and mark != "精英":
            rep.pend("monsters", rid, "tier",
                     f"源标注「{mark}」不是明确的『精英』，按规则保留 null")
        if not traits:
            rep.pend("monsters", rid, "traits", "源未给特性行" if "特性【" not in body else "源写『无』")
        if not gain_txt:
            rep.pend("monsters", rid, "drops", "源未给收获")
        monsters.append(rec)
    return monsters


# =====================================================================
# 宝箱
# =====================================================================
def parse_chests(path: Path, rep: Report):
    lines = path.read_text(encoding="utf-8").splitlines()
    chests = []
    for i, line in enumerate(lines, start=1):
        s = line.strip()
        if not s.startswith("·"):
            continue
        m = re.match(r"^·(?P<name>[^：:]+)[：:](?P<body>.*)$", s)
        if not m:
            continue
        name = m.group("name").strip()
        if name not in CHEST_TIER:
            continue
        tier = CHEST_TIER[name]
        body = m.group("body").strip()
        chests.append({
            "id": f"chest_{tier}",
            "tier": tier,
            "fixed": False,
            "contents": [],
            "notes": body,
            "_source": f"{path.name}!L{i}",
        })
        rep.pend("chests", f"chest_{tier}", "fixed",
                 "源只描述摆放位置/生成条件，未说明内容是否固定；暂 false")
        rep.pend("chests", f"chest_{tier}", "contents",
                 "源为奖品池描述，未给出具体 item id；contents=[]")
    return chests


# =====================================================================
# 祭坛
# =====================================================================
def render_tier(body: str, tier_index: int):
    """把 (a/b/c/d) 四档组替换为第 tier_index 档的值。"""
    def repl(m):
        parts = [p for p in m.group(1).split("/") if p != ""]
        if len(parts) != 4:
            return m.group(0)
        return parts[tier_index]

    return re.sub(r"\((\d+(?:/\d+){3})\)", repl, body)


def parse_altars(path: Path, rep: Report):
    lines = path.read_text(encoding="utf-8").splitlines()
    altars, rules = [], []
    pending_body = None
    for i, line in enumerate(lines, start=1):
        s = line.strip()
        if s.startswith("/*解释："):
            rules.append(re.sub(r"^/\*解释：|：?\*/$", "", s).strip())
            continue
        m = re.match(r"^·(?P<kind>[^·]+?祭坛)-(?P<cn>[^·]+)·(?P<en>[A-Za-z]+)[：:](?P<body>.*)$", s)
        if not m:
            continue
        kind, cn, en = m.group("kind"), m.group("cn").strip(), m.group("en")
        body = m.group("body")
        body = re.sub(r"/\*.*?\*/", "", body).strip()
        if en.lower() not in ALTAR_ENUM:
            rep.skip("altars", f"{kind}-{cn}", f"未知祭坛英文名 {en}", f"{path.name}!L{i}")
            continue
        tiers = []
        has_number = bool(re.search(r"\(\d+(?:/\d+){3}\)", body))
        cost = ["选定装备属性清0且无法卸下"] if en.lower() == "texts" else []
        for t in range(4):
            rendered = render_tier(body, t)
            effects = [f"第{t + 1}档：{rendered}"]
            item = {"tier": t + 1, "effects": effects}
            if cost:
                item["cost"] = cost
            tiers.append(item)
        altars.append({
            "id": f"altar_{en.lower()}",
            "type": ALTAR_ENUM[en.lower()],
            "region": None,
            "effects_by_tier": tiers,
            "rules": [],   # 统一在最后填全局规则
            "_source": f"{path.name}!L{i}",
        })
        if not has_number:
            rep.pend("altars", f"altar_{en.lower()}", "effects_by_tier",
                     "源未给分档数值，四档文本相同")
        pending_body = None
    if rules:
        for a in altars:
            a["rules"] = list(rules)
    otherwise_rules = rules if rules else []
    return altars, otherwise_rules


# =====================================================================
def main(argv=None):
    ap = argparse.ArgumentParser(description="CA 设定集 → 契约 JSON 转换器")
    ap.add_argument("--xlsx", required=True)
    ap.add_argument("--monster-txt", required=True)
    ap.add_argument("--altar-txt", required=True)
    ap.add_argument("--out", default=str(ROOT / "converted" / "contract_from_source.json"))
    ap.add_argument("--report", default=str(ROOT / "converted" / "转换报告.json"))
    ap.add_argument("--snapshot-hash-file", default="",
                    help="默认对 --xlsx 求 sha256；也可显式传入")
    args = ap.parse_args(argv)

    xlsx = Path(args.xlsx)
    monster_txt = Path(args.monster_txt)
    altar_txt = Path(args.altar_txt)
    out = Path(args.out)
    report_path = Path(args.report)
    out.parent.mkdir(parents=True, exist_ok=True)

    rep = Report()
    artifact_rows = load_artifact_rows(xlsx)
    chars, classes, weapons = load_characters(xlsx, rep, artifact_rows)
    fill_weapon_effects(xlsx, weapons, rep)
    monsters = parse_monsters(monster_txt, rep)
    chests = parse_chests(altar_txt, rep)
    altars, rules = parse_altars(altar_txt, rep)
    if not rules:
        rep.pend("altars", "*", "rules", "全局祭坛规则未解析到")

    doc = {
        "meta": {
            "schema_version": SCHEMA_VERSION,
            "project_id": PROJECT_ID,
            "official_version": None,
            "source": f"{xlsx.name} + {monster_txt.name} + {altar_txt.name}（2026-12-04 桌面快照）",
            "source_snapshot_hash": "sha256:",
            "exported_at": datetime.now(TZ).isoformat(timespec="seconds"),
            "generator": "convert_xlsx.py v0.1",
        },
        "collections": {
            "characters": chars,
            "classes": classes,
            "monsters": monsters,
            "weapons": list(weapons.values()),
            "armors": [],
            "accessories": [],
            "skills": [],
            "buffs": [],
            "items": [],
            "materials": [],
            "chests": chests,
            "altars": altars,
            "quests": [],
            "encounters": [],
            "shops": [],
            "floors": [],
        },
    }

    hash_hex = args.snapshot_hash_file or sha256_file(xlsx)
    doc["meta"]["source_snapshot_hash"] = f"sha256:{hash_hex}"

    # 去掉内部 _source，写盘用干净 JSON；_source 只进报告
    sources_map = {}

    def strip_sources(obj, path):
        if isinstance(obj, dict):
            for k in list(obj.keys()):
                if k == "_source":
                    sources_map[path or "$"] = obj.pop(k)
                else:
                    strip_sources(obj[k], f"{path}.{k}")
        elif isinstance(obj, list):
            for i, v in enumerate(obj):
                strip_sources(v, f"{path}[{i}]")

    strip_sources(doc, "$")

    schema = V.load_json(str(ROOT / "schema_v0.json"))
    errors, warnings = V.validate_document(doc, schema)

    out.write_text(json.dumps(doc, ensure_ascii=False, indent=2), encoding="utf-8")

    counts = {k: len(v) for k, v in doc["collections"].items() if v}
    report = {
        "generated_at": doc["meta"]["exported_at"],
        "converter": "convert_xlsx.py v0.1",
        "schema_version": SCHEMA_VERSION,
        "inputs": {
            "xlsx": {"path": str(xlsx), "sha256": sha256_file(xlsx)},
            "monster_txt": {"path": str(monster_txt), "sha256": sha256_file(monster_txt)},
            "altar_txt": {"path": str(altar_txt), "sha256": sha256_file(altar_txt)},
        },
        "outputs": {"contract": str(out), "report": str(report_path)},
        "counts": counts,
        "skipped": rep.skipped,
        "unmapped_fields": rep.unmapped,
        "pending_fields": rep.pending,
        "source_map": sources_map,
        "validation": {
            "error_count": len(errors),
            "warning_count": len(warnings),
            "errors": errors,
            "warnings": warnings,
        },
    }
    report_path.parent.mkdir(parents=True, exist_ok=True)
    report_path.write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    print(json.dumps({
        "contract": str(out),
        "report": str(report_path),
        "counts": counts,
        "error_count": len(errors),
        "warning_count": len(warnings),
        "skipped": len(rep.skipped),
        "unmapped": len(rep.unmapped),
        "pending": len(rep.pending),
    }, ensure_ascii=False))
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
