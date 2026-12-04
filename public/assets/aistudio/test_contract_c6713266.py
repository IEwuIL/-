#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
契约校验器正/反向测试
运行：python test_contract.py
退出码：0=全部通过；1=有失败。
"""

import copy
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE.parent))
from validate_contract import validate_document  # noqa: E402

ROOT = HERE.parent
SCHEMA = json.loads((ROOT / "schema_v0.json").read_text(encoding="utf-8"))
BASE = json.loads((ROOT / "golden_sample" / "contract.json").read_text(encoding="utf-8"))

results = []


def codes(issues):
    return {i["code"] for i in issues}


def case(name, expect, kind="error", mutate=None):
    doc = copy.deepcopy(BASE)
    if mutate:
        mutate(doc)
    errors, warnings = validate_document(doc, SCHEMA)
    pool = warnings if kind == "warning" else errors
    got = codes(pool)
    results.append((name, expect in got, expect, sorted(got)))


def main():
    # 0) 正向：Golden Sample 必须通过（仅允许内容未定的 warning）
    errors, warnings = validate_document(copy.deepcopy(BASE), SCHEMA)
    results.append(("正向：Golden Sample 通过", not errors, "0 errors", sorted(codes(errors))))

    # 1) 必填字段（可 null 不可缺）
    case("反向：缺 artifact_id 字段", "E-SCHEMA-REQUIRED",
         mutate=lambda d: d["collections"]["characters"][0].pop("artifact_id"))
    case("反向：缺 monster.drops 字段", "E-SCHEMA-REQUIRED",
         mutate=lambda d: d["collections"]["monsters"][0].pop("drops"))
    doc = copy.deepcopy(BASE)
    errs, _ = validate_document(doc, SCHEMA)
    results.append(("正向：artifact_id=null 合法",
                    not any("artifact_id" in e["path"] for e in errs), "无 artifact 错误", []))

    # 2) 类型/枚举/模式/额外字段
    case("反向：class_id 类型错误", "E-SCHEMA-TYPE",
         mutate=lambda d: d["collections"]["characters"][0].__setitem__("class_id", 123))
    case("反向：weapon_type 不在枚举", "E-SCHEMA-ENUM",
         mutate=lambda d: d["collections"]["characters"][0].__setitem__("weapon_type", "scythe"))
    case("反向：monster.tier 不在枚举", "E-SCHEMA-ENUM",
         mutate=lambda d: d["collections"]["monsters"][0].__setitem__("tier", "rare"))
    case("反向：id 违反 pattern", "E-SCHEMA-PATTERN",
         mutate=lambda d: d["collections"]["characters"][0].__setitem__("id", "Bad Id"))
    case("反向：character 额外字段", "E-SCHEMA-ADDITIONAL",
         mutate=lambda d: d["collections"]["characters"][0].__setitem__("foo", 1))
    case("反向：meta.schema_version 格式", "E-SCHEMA-PATTERN",
         mutate=lambda d: d["meta"].__setitem__("schema_version", "1.0"))
    case("反向：meta.official_version 类型", "E-SCHEMA-TYPE",
         mutate=lambda d: d["meta"].__setitem__("official_version", 7))

    # 3) 数值范围/档位
    case("反向：difficulty_band 超出 1..10", "E-SCHEMA-RANGE",
         mutate=lambda d: d["collections"]["monsters"][0].__setitem__("difficulty_band", 11))
    case("反向：闪避超过 50%", "E-SCHEMA-RANGE",
         mutate=lambda d: d["collections"]["monsters"][0].__setitem__("evasion", 70))

    # 4) id 唯一
    case("反向：角色 id 重复", "E-ID-DUP",
         mutate=lambda d: d["collections"]["characters"][1].__setitem__("id", "canyue"))

    # 5) 外键
    case("反向：职业外键不存在", "E-REF-CLASS",
         mutate=lambda d: d["collections"]["characters"][0].__setitem__("class_id", "mage"))
    case("反向：artifact 指向非神器", "E-REF-ARTIFACT",
         mutate=lambda d: d["collections"]["characters"][0].__setitem__("artifact_id", "baoxiang_normal_1"))
    case("反向：怪物掉落引用不存在", "E-REF-DROP",
         mutate=lambda d: d["collections"]["monsters"][0].__setitem__("drops", ["item_nope"]))
    case("反向：怪物元素键非法", "E-ENUM-KEY",
         mutate=lambda d: d["collections"]["monsters"][0]["affinity"].__setitem__("water", 1))
    case("反向：宝箱内容引用不存在", "E-REF-CHEST",
         mutate=lambda d: d["collections"]["chests"][0].__setitem__("contents", ["item_nope"]))
    case("反向：层内怪物引用不存在", "E-REF-ENTITY",
         mutate=lambda d: [e for e in d["collections"]["floors"][0]["entities"]
                           if e["type"] == "monster"][0].__setitem__("monster_id", "nope"))
    case("反向：遭遇层引用不存在", "E-REF-ENCOUNTER-FLOOR",
         mutate=lambda d: d["collections"].__setitem__("encounters", [
             {"id": "e1", "floor_id": "floor_nope", "monster_ids": [], "forced": True}]))
    case("反向：遭遇怪物引用不存在", "E-REF-ENCOUNTER-MONSTER",
         mutate=lambda d: d["collections"].__setitem__("encounters", [
             {"id": "e1", "floor_id": "floor_sample_1", "monster_ids": ["nope"], "forced": True}]))
    case("反向：商店商品引用不存在", "E-REF-SHOP",
         mutate=lambda d: d["collections"].__setitem__("shops", [
             {"id": "s1", "npc_id": "npc_1", "stock": [
                 {"item_id": "nope", "price": 1, "quantity": 1}]}]))

    # 6) 业务规则：武器/防具槽位、35 级技能位、祭坛档位
    case("反向：武器 slot 错写为 head", "E-WEAPON-SLOT",
         mutate=lambda d: d["collections"]["weapons"][0].__setitem__("slot", "head"))
    case("反向：防具 slot 非法", "E-SCHEMA-ENUM",
         mutate=lambda d: d["collections"].__setitem__("armors", [
             {"id": "armor_1", "display_name": "测试甲", "quality": "common",
              "slot": "hat", "effects": []}]))
    case("反向：35 级技能位仍可圣甲虫强化", "E-SKILL-LEVEL",
         mutate=lambda d: d["collections"].__setitem__("skills", [
             {"id": "s35", "display_name": "神树", "owner_character_id": "canyue",
              "learn_level": 35, "max_level": 1, "scarab_compatible": True, "effects": []}]))
    case("反向：35 级技能位 owner 不存在", "E-REF-SKILL-OWNER",
         mutate=lambda d: d["collections"].__setitem__("skills", [
             {"id": "s35", "display_name": "神树", "owner_character_id": "nobody",
              "learn_level": 35, "max_level": 1, "scarab_compatible": False, "effects": []}]))
    case("反向：祭坛档位乱序", "E-ALTAR-TIERS",
         mutate=lambda d: d["collections"]["altars"][0]["effects_by_tier"].reverse())
    case("反向：祭坛只有 3 档", "E-SCHEMA-ITEMS",
         mutate=lambda d: d["collections"]["altars"][0]["effects_by_tier"].pop())

    # 7) 楼层坐标与网格
    case("反向：行宽不足", "E-FLOOR-ROW-WIDTH",
         mutate=lambda d: d["collections"]["floors"][0]["cells"].__setitem__(0, "#####"))
    case("反向：行数不足", "E-FLOOR-ROWS",
         mutate=lambda d: d["collections"]["floors"][0]["cells"].pop())
    case("反向：实体越界", "E-FLOOR-OOB",
         mutate=lambda d: [e for e in d["collections"]["floors"][0]["entities"]
                           if e["type"] == "monster"][0]["position"].__setitem__("x", 10))
    case("反向：实体落在墙上", "E-FLOOR-WALL",
         mutate=lambda d: [e for e in d["collections"]["floors"][0]["entities"]
                           if e["type"] == "chest"][0].__setitem__("position", {"x": 0, "z": 0}))
    case("反向：楼层内实体 id 重复", "E-FLOOR-DUP-ENTITY",
         mutate=lambda d: [e for e in d["collections"]["floors"][0]["entities"]
                           if e["type"] == "chest"][0].__setitem__("id", "start_1"))
    case("反向：坐标语义错误", "E-SCHEMA-CONST",
         mutate=lambda d: d["collections"]["floors"][0].__setitem__(
             "coordinate_system", "origin_top_left_y_up"))

    # 8) 空值规则
    case("反向：monster.region=null 不允许", "E-SCHEMA-TYPE",
         mutate=lambda d: d["collections"]["monsters"][0].__setitem__("region", None))
    case("正向：宝箱空内容仅 warning", "W-CHEST-EMPTY", "warning")

    # 汇总
    failed = [r for r in results if not r[1]]
    for name, ok, expect, got in results:
        print(("[PASS] " if ok else "[FAIL] ") + name +
              ("" if ok else f"  期望 {expect}，实际 {got}"))
    print(f"\n共 {len(results)} 项：通过 {len(results) - len(failed)}，失败 {len(failed)}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
