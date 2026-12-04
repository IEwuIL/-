#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
CA 数据契约 v0.1.0 校验器（无第三方依赖）

用法：
    python validate_contract.py --data golden_sample/contract.json
    python validate_contract.py --data x.json --json

覆盖：
    1. JSON Schema 结构（类型/必填/枚举/const/pattern/min/max/additionalProperties/anyOf/$ref）
    2. 空值规则（"可 null 不可缺"；null 只出现在 schema 允许处）
    3. 外键（class / artifact / skill owner / monster drop / chest contents / encounter / floor entity）
    4. 档位（monster 1~10 整数；equipment 小中大极大；数值范围）
    5. 楼层坐标与网格（行数=height、行宽=width、实体越界、墙体占位、实体 id 唯一）
    6. 跨集合业务规则（武器/防具槽位、35 级技能位、祭坛 4 档）

退出码：0=无 error（warning 不影响），1=有 error，2=输入/参数错误。
"""

import argparse
import json
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
DEFAULT_SCHEMA = HERE / "schema_v0.json"
DEFAULT_DATA = HERE / "golden_sample" / "contract.json"

ELEMENTS = {"fire", "ice", "thunder", "wind", "earth", "light", "dark"}
EQUIP_SLOTS = {"head", "top", "bottom", "shoes"}
ACCESSORY_SLOTS = {"ring", "amulet", "collar"}
RESOURCE_KEYS = {"hp", "pp", "scarab", "pyramid_energy"}
DATETIME_RE = re.compile(r"^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$")


def _is_type(value, t):
    if t == "object":
        return isinstance(value, dict)
    if t == "array":
        return isinstance(value, list)
    if t == "string":
        return isinstance(value, str)
    if t == "integer":
        return isinstance(value, int) and not isinstance(value, bool)
    if t == "number":
        return isinstance(value, (int, float)) and not isinstance(value, bool)
    if t == "boolean":
        return isinstance(value, bool)
    if t == "null":
        return value is None
    return False


def _resolve(ref, root):
    name = ref.split("/")[-1]
    return root["$defs"][name]


def _check(value, schema, root, path, errors):
    """最小 JSON Schema 校验；只覆盖契约里实际用到的关键字。"""
    if schema is True or schema == {}:
        return

    if "$ref" in schema:
        _check(value, _resolve(schema["$ref"], root), root, path, errors)
        return

    if "anyOf" in schema:
        branch_errors = []
        for branch in schema["anyOf"]:
            local = []
            _check(value, branch, root, path, local)
            if not local:
                return
            branch_errors.append(local)
        first = branch_errors[0][0] if branch_errors and branch_errors[0] else None
        hint = f"（首个分支：{first['path']} {first['message']}）" if first else ""
        errors.append(dict(level="error", code="E-SCHEMA-ANYOF", path=path,
                           message=f"不满足 anyOf 任一分支{hint}"))
        return

    if "type" in schema:
        types = schema["type"] if isinstance(schema["type"], list) else [schema["type"]]
        if not any(_is_type(value, t) for t in types):
            errors.append(dict(level="error", code="E-SCHEMA-TYPE", path=path,
                               message=f"类型应为 {'/'.join(types)}，实际 {type(value).__name__}"))
            return

    if "enum" in schema and value not in schema["enum"]:
        errors.append(dict(level="error", code="E-SCHEMA-ENUM", path=path,
                           message=f"取值 {value!r} 不在枚举 {schema['enum']}"))
    if "const" in schema and value != schema["const"]:
        errors.append(dict(level="error", code="E-SCHEMA-CONST", path=path,
                           message=f"必须等于 {schema['const']!r}"))

    if isinstance(value, str):
        if "pattern" in schema and not re.search(schema["pattern"], value):
            errors.append(dict(level="error", code="E-SCHEMA-PATTERN", path=path,
                               message=f"字符串 {value!r} 不匹配 {schema['pattern']}"))
        if "format" in schema and schema["format"] == "date-time" and not DATETIME_RE.match(value):
            errors.append(dict(level="error", code="E-SCHEMA-FORMAT", path=path,
                               message=f"不是合法 date-time：{value!r}"))
        if "minLength" in schema and len(value) < schema["minLength"]:
            errors.append(dict(level="error", code="E-SCHEMA-RANGE", path=path,
                               message=f"长度应 ≥ {schema['minLength']}"))

    if isinstance(value, (int, float)) and not isinstance(value, bool):
        if "minimum" in schema and value < schema["minimum"]:
            errors.append(dict(level="error", code="E-SCHEMA-RANGE", path=path,
                               message=f"应 ≥ {schema['minimum']}，实际 {value}"))
        if "maximum" in schema and value > schema["maximum"]:
            errors.append(dict(level="error", code="E-SCHEMA-RANGE", path=path,
                               message=f"应 ≤ {schema['maximum']}，实际 {value}"))
        if "exclusiveMinimum" in schema and value <= schema["exclusiveMinimum"]:
            errors.append(dict(level="error", code="E-SCHEMA-RANGE", path=path,
                               message=f"应 > {schema['exclusiveMinimum']}，实际 {value}"))

    if isinstance(value, list):
        if "minItems" in schema and len(value) < schema["minItems"]:
            errors.append(dict(level="error", code="E-SCHEMA-ITEMS", path=path,
                               message=f"数组元素应 ≥ {schema['minItems']}，实际 {len(value)}"))
        if "maxItems" in schema and len(value) > schema["maxItems"]:
            errors.append(dict(level="error", code="E-SCHEMA-ITEMS", path=path,
                               message=f"数组元素应 ≤ {schema['maxItems']}，实际 {len(value)}"))
        if "items" in schema:
            for i, item in enumerate(value):
                _check(item, schema["items"], root, f"{path}[{i}]", errors)

    if isinstance(value, dict):
        for key in schema.get("required", []):
            if key not in value:
                errors.append(dict(level="error", code="E-SCHEMA-REQUIRED", path=path,
                                   message=f"缺少必填字段 {key!r}"))
        props = schema.get("properties", {})
        for key, val in value.items():
            if key in props:
                _check(val, props[key], root, f"{path}.{key}", errors)
            elif schema.get("additionalProperties") is False:
                errors.append(dict(level="error", code="E-SCHEMA-ADDITIONAL", path=f"{path}.{key}",
                                   message=f"不允许的额外字段 {key!r}"))
            elif isinstance(schema.get("additionalProperties"), dict):
                _check(val, schema["additionalProperties"], root, f"{path}.{key}", errors)


def _ids(collections, name):
    return {obj.get("id") for obj in collections.get(name, []) if isinstance(obj, dict)}


def _get(collections, name, oid):
    for obj in collections.get(name, []):
        if isinstance(obj, dict) and obj.get("id") == oid:
            return obj
    return None


def _resolve_ref(collections, oid, names, code, path, errors):
    if oid is None:
        return
    for name in names:
        if _get(collections, name, oid) is not None:
            return
    errors.append(dict(level="error", code=code, path=path,
                       message=f"引用 {oid!r} 在 {names} 中不存在"))


def validate_document(doc, schema):
    errors, warnings = [], []
    _check(doc, schema, schema, "$", errors)
    if not isinstance(doc, dict):
        return errors, warnings

    collections = doc.get("collections")
    if not isinstance(collections, dict):
        return errors, warnings

    # 1) id 唯一
    for name, items in collections.items():
        if not isinstance(items, list):
            continue
        seen = set()
        for i, obj in enumerate(items):
            if not isinstance(obj, dict):
                continue
            oid = obj.get("id")
            if oid is None:
                continue
            if oid in seen:
                errors.append(dict(level="error", code="E-ID-DUP", path=f"$.collections.{name}[{i}].id",
                                   message=f"集合 {name} 内 id 重复：{oid!r}"))
            seen.add(oid)
    # 跨集合全局唯一（引用时更容易发现错配）
    all_ids = {}
    for name, items in collections.items():
        for obj in items if isinstance(items, list) else []:
            if isinstance(obj, dict) and obj.get("id"):
                all_ids.setdefault(obj["id"], []).append(name)
    for oid, names in all_ids.items():
        if len(names) > 1:
            errors.append(dict(level="error", code="E-ID-CROSS-DUP", path="$",
                               message=f"id {oid!r} 在多个集合重复：{names}"))

    # 2) classes
    for i, cls in enumerate(collections.get("classes", [])):
        if not isinstance(cls, dict):
            continue
        if not cls.get("weapon_types"):
            errors.append(dict(level="error", code="E-CLASS-WEAPONS",
                               path=f"$.collections.classes[{i}].weapon_types",
                               message="职业至少允许一种武器类型"))

    # 3) weapons / armors / accessories 槽位
    for i, w in enumerate(collections.get("weapons", [])):
        if not isinstance(w, dict):
            continue
        if w.get("slot") != "weapon":
            errors.append(dict(level="error", code="E-WEAPON-SLOT",
                               path=f"$.collections.weapons[{i}].slot",
                               message="weapons 的 slot 必须是 weapon"))
        if not w.get("weapon_type"):
            errors.append(dict(level="error", code="E-WEAPON-TYPE",
                               path=f"$.collections.weapons[{i}].weapon_type",
                               message="武器必须给 weapon_type"))
    for i, a in enumerate(collections.get("armors", [])):
        if isinstance(a, dict) and a.get("slot") not in EQUIP_SLOTS:
            errors.append(dict(level="error", code="E-ARMOR-SLOT",
                               path=f"$.collections.armors[{i}].slot",
                               message=f"armors 的 slot 必须是 {sorted(EQUIP_SLOTS)}"))

    # 4) characters：职业、神器、初始装备
    for i, ch in enumerate(collections.get("characters", [])):
        if not isinstance(ch, dict):
            continue
        _resolve_ref(collections, ch.get("class_id"), ["classes"], "E-REF-CLASS",
                     f"$.collections.characters[{i}].class_id", errors)
        aid = ch.get("artifact_id")
        if aid is not None:
            art = _get(collections, "weapons", aid)
            if art is None or art.get("quality") != "artifact":
                errors.append(dict(level="error", code="E-REF-ARTIFACT",
                                   path=f"$.collections.characters[{i}].artifact_id",
                                   message=f"artifact_id {aid!r} 必须是 weapons 中 quality=artifact 的条目"))
        for j, se in enumerate(ch.get("start_equipment", []) or []):
            if isinstance(se, dict) and se.get("item_id") is not None:
                _resolve_ref(collections, se["item_id"], ["weapons", "armors", "accessories"],
                             "E-REF-EQUIP", f"$.collections.characters[{i}].start_equipment[{j}].item_id", errors)

    # 5) monsters：掉落、技能、元素键
    for i, mon in enumerate(collections.get("monsters", [])):
        if not isinstance(mon, dict):
            continue
        for j, drop in enumerate(mon.get("drops", []) or []):
            _resolve_ref(collections, drop, ["items", "materials", "weapons", "armors", "accessories"],
                         "E-REF-DROP", f"$.collections.monsters[{i}].drops[{j}]", errors)
        for j, sid in enumerate(mon.get("skills", []) or []):
            _resolve_ref(collections, sid, ["skills"], "E-REF-SKILL",
                         f"$.collections.monsters[{i}].skills[{j}]", errors)
        for field in ("affinity", "resistance"):
            data = mon.get(field) or {}
            if isinstance(data, dict):
                bad = [k for k in data if k not in ELEMENTS]
                if bad:
                    errors.append(dict(level="error", code="E-ENUM-KEY",
                                       path=f"$.collections.monsters[{i}].{field}",
                                       message=f"元素键不合法：{bad}"))

    # 6) skills：owner、35 级位
    for i, sk in enumerate(collections.get("skills", [])):
        if not isinstance(sk, dict):
            continue
        _resolve_ref(collections, sk.get("owner_character_id"), ["characters"], "E-REF-SKILL-OWNER",
                     f"$.collections.skills[{i}].owner_character_id", errors)
        if sk.get("learn_level") == 35 and (sk.get("max_level") != 1 or sk.get("scarab_compatible") is not False):
            errors.append(dict(level="error", code="E-SKILL-LEVEL",
                               path=f"$.collections.skills[{i}]",
                               message="35 级技能位必须 max_level=1 且 scarab_compatible=false"))

    # 7) chests
    for i, c in enumerate(collections.get("chests", [])):
        if not isinstance(c, dict):
            continue
        contents = c.get("contents") or []
        if not contents:
            warnings.append(dict(level="warning", code="W-CHEST-EMPTY",
                                 path=f"$.collections.chests[{i}]",
                                 message="contents 为空：表示“内容未定”，导出前应由设计确认"))
        for j, iid in enumerate(contents):
            _resolve_ref(collections, iid, ["items", "materials", "weapons", "armors", "accessories"],
                         "E-REF-CHEST", f"$.collections.chests[{i}].contents[{j}]", errors)

    # 8) altars：4 档必须齐全且序为 1..4
    for i, al in enumerate(collections.get("altars", [])):
        if not isinstance(al, dict):
            continue
        tiers = [t.get("tier") for t in (al.get("effects_by_tier") or []) if isinstance(t, dict)]
        if tiers != [1, 2, 3, 4]:
            errors.append(dict(level="error", code="E-ALTAR-TIERS",
                               path=f"$.collections.altars[{i}].effects_by_tier",
                               message=f"effects_by_tier 必须按 [1,2,3,4] 给出 4 档，实际 {tiers}"))

    # 9) encounters
    for i, en in enumerate(collections.get("encounters", [])):
        if not isinstance(en, dict):
            continue
        _resolve_ref(collections, en.get("floor_id"), ["floors"], "E-REF-ENCOUNTER-FLOOR",
                     f"$.collections.encounters[{i}].floor_id", errors)
        for j, mid in enumerate(en.get("monster_ids", []) or []):
            _resolve_ref(collections, mid, ["monsters"], "E-REF-ENCOUNTER-MONSTER",
                         f"$.collections.encounters[{i}].monster_ids[{j}]", errors)

    # 10) shops stock
    for i, sh in enumerate(collections.get("shops", [])):
        if not isinstance(sh, dict):
            continue
        for j, st in enumerate(sh.get("stock", []) or []):
            if isinstance(st, dict) and st.get("item_id") is not None:
                _resolve_ref(collections, st["item_id"], ["items", "materials", "weapons", "armors", "accessories"],
                             "E-REF-SHOP", f"$.collections.shops[{i}].stock[{j}].item_id", errors)

    # 11) floors：网格/坐标/实体
    for i, fl in enumerate(collections.get("floors", [])):
        if not isinstance(fl, dict):
            continue
        w, h = fl.get("width"), fl.get("height")
        cells = fl.get("cells") or []
        if isinstance(w, int) and isinstance(h, int):
            if len(cells) != h:
                errors.append(dict(level="error", code="E-FLOOR-ROWS",
                                   path=f"$.collections.floors[{i}].cells",
                                   message=f"行数应等于 height={h}，实际 {len(cells)}"))
            for r, row in enumerate(cells):
                if isinstance(row, str) and len(row) != w:
                    errors.append(dict(level="error", code="E-FLOOR-ROW-WIDTH",
                                       path=f"$.collections.floors[{i}].cells[{r}]",
                                       message=f"行宽应等于 width={w}，实际 {len(row)}"))
        seen_entity = set()
        for j, ent in enumerate(fl.get("entities", []) or []):
            if not isinstance(ent, dict):
                continue
            eid = ent.get("id")
            if eid in seen_entity:
                errors.append(dict(level="error", code="E-FLOOR-DUP-ENTITY",
                                   path=f"$.collections.floors[{i}].entities[{j}].id",
                                   message=f"楼层内实体 id 重复：{eid!r}"))
            seen_entity.add(eid)
            pos = ent.get("position") or {}
            x, z = pos.get("x"), pos.get("z")
            etype = ent.get("type")
            if isinstance(x, int) and isinstance(z, int) and isinstance(w, int) and isinstance(h, int):
                if not (0 <= x < w and 0 <= z < h):
                    errors.append(dict(level="error", code="E-FLOOR-OOB",
                                       path=f"$.collections.floors[{i}].entities[{j}].position",
                                       message=f"实体超出地图范围：({x},{z})，地图 {w}x{h}"))
                    continue
                if isinstance(cells, list) and 0 <= z < len(cells) and isinstance(cells[z], str):
                    row = cells[z]
                    if 0 <= x < len(row) and row[x] == "#":
                        errors.append(dict(level="error", code="E-FLOOR-WALL",
                                           path=f"$.collections.floors[{i}].entities[{j}].position",
                                           message=f"实体 ({x},{z}) 落在墙体 '#' 上"))
            if etype == "monster":
                _resolve_ref(collections, ent.get("monster_id"), ["monsters"], "E-REF-ENTITY",
                             f"$.collections.floors[{i}].entities[{j}].monster_id", errors)
            elif etype == "chest":
                _resolve_ref(collections, ent.get("chest_id"), ["chests"], "E-REF-ENTITY",
                             f"$.collections.floors[{i}].entities[{j}].chest_id", errors)
            elif etype == "altar":
                _resolve_ref(collections, ent.get("altar_id"), ["altars"], "E-REF-ENTITY",
                             f"$.collections.floors[{i}].entities[{j}].altar_id", errors)
            elif etype == "item":
                _resolve_ref(collections, ent.get("item_id"), ["items", "materials", "weapons", "armors", "accessories"],
                             "E-REF-ENTITY", f"$.collections.floors[{i}].entities[{j}].item_id", errors)
            elif etype == "stairs":
                _resolve_ref(collections, ent.get("target_floor_id"), ["floors"], "E-REF-ENTITY",
                             f"$.collections.floors[{i}].entities[{j}].target_floor_id", errors)

    return errors, warnings


def load_json(path):
    with open(path, "r", encoding="utf-8") as f:
        return json.load(f)


def main(argv=None):
    ap = argparse.ArgumentParser(description="CA 数据契约校验器")
    ap.add_argument("--data", default=str(DEFAULT_DATA), help="待校验的契约 JSON")
    ap.add_argument("--schema", default=str(DEFAULT_SCHEMA), help="契约 schema 路径")
    ap.add_argument("--json", action="store_true", help="输出机器可读 JSON")
    args = ap.parse_args(argv)

    try:
        schema = load_json(args.schema)
        doc = load_json(args.data)
    except Exception as exc:  # noqa: BLE001
        print(f"输入错误：{exc}", file=sys.stderr)
        return 2

    errors, warnings = validate_document(doc, schema)
    result = dict(data=str(args.data), schema=str(args.schema),
                  error_count=len(errors), warning_count=len(warnings),
                  errors=errors, warnings=warnings)
    if args.json:
        print(json.dumps(result, ensure_ascii=False, indent=2))
    else:
        print(f"校验对象：{result['data']}")
        print(f"结果：error {len(errors)} / warning {len(warnings)}")
        for issue in errors:
            print(f"  [ERROR] {issue['code']} @ {issue['path']}: {issue['message']}")
        for issue in warnings:
            print(f"  [WARN ] {issue['code']} @ {issue['path']}: {issue['message']}")
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
