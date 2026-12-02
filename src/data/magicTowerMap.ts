export type TileCategory = 'architecture' | 'door' | 'stairs' | 'monster' | 'item';

export type TileCode =
  | '#' // 墙壁 Wall
  | '.' // 地板 Floor
  | 'v' // 下楼楼梯 Stairs Down (Entrance)
  | '^' // 上楼楼梯 Stairs Up (Exit)
  | 'Y' // 黄门 Yellow Door
  | 'B' // 蓝门 Blue Door
  | 'R' // 红门 Red Door
  | 'G' // 铁栅门 Iron Gate
  | 'g' // 绿史莱姆 Green Slime
  | 'r' // 红史莱姆 Red Slime
  | 's' // 骷髅士兵 Skeleton
  | 'b' // 小蝙蝠 Vampire Bat
  | 'k' // 守卫骑士 Armored Guard
  | 'W' // 暗黑法师 Boss Dark Wizard
  | '1' // 黄钥匙 Yellow Key
  | '2' // 蓝钥匙 Blue Key
  | '3' // 红钥匙 Red Key
  | 'p' // 红药水 Red Potion
  | 'P' // 蓝药水 Blue Potion
  | 'a' // 红宝石 Attack Gem
  | 'd' // 蓝宝石 Defense Gem
  | 'S' // 铁剑 Iron Sword
  | 'H'; // 铁盾 Iron Shield

export interface TileMeta {
  code: TileCode;
  nameZh: string;
  godotNodePrefix: string;
  category: TileCategory;
  color: string;
  shortTag: string;
}

export const GRID_SIZE = 30;

export const TILE_META: Record<TileCode, TileMeta> = {
  '#': {
    code: '#',
    nameZh: '石砖墙壁',
    godotNodePrefix: 'Wall',
    category: 'architecture',
    color: '#334155',
    shortTag: '墙',
  },
  '.': {
    code: '.',
    nameZh: '地牢地板',
    godotNodePrefix: 'Floor',
    category: 'architecture',
    color: '#1e293b',
    shortTag: '地',
  },
  v: {
    code: 'v',
    nameZh: '下楼楼梯（入口）',
    godotNodePrefix: 'Stairs_Down',
    category: 'stairs',
    color: '#38bdf8',
    shortTag: '下',
  },
  '^': {
    code: '^',
    nameZh: '上楼楼梯（出口）',
    godotNodePrefix: 'Stairs_Up',
    category: 'stairs',
    color: '#fde047',
    shortTag: '上',
  },
  Y: {
    code: 'Y',
    nameZh: '黄门',
    godotNodePrefix: 'Door_Yellow',
    category: 'door',
    color: '#eab308',
    shortTag: '黄',
  },
  B: {
    code: 'B',
    nameZh: '蓝门',
    godotNodePrefix: 'Door_Blue',
    category: 'door',
    color: '#3b82f6',
    shortTag: '蓝',
  },
  R: {
    code: 'R',
    nameZh: '红门',
    godotNodePrefix: 'Door_Red',
    category: 'door',
    color: '#ef4444',
    shortTag: '红',
  },
  G: {
    code: 'G',
    nameZh: '铁栅门',
    godotNodePrefix: 'Door_Iron',
    category: 'door',
    color: '#94a3b8',
    shortTag: '铁',
  },
  g: {
    code: 'g',
    nameZh: '绿史莱姆',
    godotNodePrefix: 'Monster_SlimeGreen',
    category: 'monster',
    color: '#22c55e',
    shortTag: '绿',
  },
  r: {
    code: 'r',
    nameZh: '红史莱姆',
    godotNodePrefix: 'Monster_SlimeRed',
    category: 'monster',
    color: '#f43f5e',
    shortTag: '红',
  },
  s: {
    code: 's',
    nameZh: '骷髅士兵',
    godotNodePrefix: 'Monster_Skeleton',
    category: 'monster',
    color: '#e2e8f0',
    shortTag: '骷',
  },
  b: {
    code: 'b',
    nameZh: '吸血蝙蝠',
    godotNodePrefix: 'Monster_Bat',
    category: 'monster',
    color: '#a855f7',
    shortTag: '蝠',
  },
  k: {
    code: 'k',
    nameZh: '重甲守卫',
    godotNodePrefix: 'Monster_Guard',
    category: 'monster',
    color: '#cbd5e1',
    shortTag: '卫',
  },
  W: {
    code: 'W',
    nameZh: '暗黑巫师 (Boss)',
    godotNodePrefix: 'Monster_BossWizard',
    category: 'monster',
    color: '#c084fc',
    shortTag: '王',
  },
  '1': {
    code: '1',
    nameZh: '黄钥匙',
    godotNodePrefix: 'Item_KeyYellow',
    category: 'item',
    color: '#facc15',
    shortTag: 'Y钥',
  },
  '2': {
    code: '2',
    nameZh: '蓝钥匙',
    godotNodePrefix: 'Item_KeyBlue',
    category: 'item',
    color: '#60a5fa',
    shortTag: 'B钥',
  },
  '3': {
    code: '3',
    nameZh: '红钥匙',
    godotNodePrefix: 'Item_KeyRed',
    category: 'item',
    color: '#f87171',
    shortTag: 'R钥',
  },
  p: {
    code: 'p',
    nameZh: '红药水 (+HP)',
    godotNodePrefix: 'Item_PotionRed',
    category: 'item',
    color: '#fb7185',
    shortTag: '红药',
  },
  P: {
    code: 'P',
    nameZh: '蓝药水 (++HP)',
    godotNodePrefix: 'Item_PotionBlue',
    category: 'item',
    color: '#38bdf8',
    shortTag: '蓝药',
  },
  a: {
    code: 'a',
    nameZh: '攻击红宝石',
    godotNodePrefix: 'Item_GemAttack',
    category: 'item',
    color: '#ef4444',
    shortTag: '攻石',
  },
  d: {
    code: 'd',
    nameZh: '防御蓝宝石',
    godotNodePrefix: 'Item_GemDefense',
    category: 'item',
    color: '#2563eb',
    shortTag: '防石',
  },
  S: {
    code: 'S',
    nameZh: '骑士铁剑',
    godotNodePrefix: 'Item_Sword',
    category: 'item',
    color: '#e2e8f0',
    shortTag: '剑',
  },
  H: {
    code: 'H',
    nameZh: '骑士铁盾',
    godotNodePrefix: 'Item_Shield',
    category: 'item',
    color: '#94a3b8',
    shortTag: '盾',
  },
};

export const TILE_LIST: TileMeta[] = Object.values(TILE_META);

/**
 * 30x30 经典魔塔俯视布局（单格宽走廊、对称宝库、中央Boss殿堂、上下楼梯）
 * 行数：30，列数：30
 */
const RAW_LAYOUT_30X30: string[] = [
  '##############################', // 00
  '#1.S.#..................#a..d#', // 01: 左上剑库 | 上部走廊 | 右上宝石剑盾库
  '#....#..####.^^^^.####..#S..H#', // 02: 上楼出口圣坛 (cols 13..16)
  '#.p..Y..1..#......#..2..R.p..#', // 03: 黄门进左上库 | 红门进右上库
  '#....#.....#......#.....#....#', // 04
  '###.####.###..##..###.####.###', // 05: 单格宽走廊闸口
  '#1..s..b...#..Y...#...b..s..2#', // 06: 东西单格宽回廊 + 中央Boss黄门
  '#.##.###.#.#......#.#.###.##.#', // 07
  '#.#..1.#.#.#k....k#.#.#.2..#.#', // 08: Boss殿堂守卫
  '#.#.##.#.#.#......#.#.#.##.#.#', // 09
  '#.#.p..#s..#k.WW.k#..s#.P..#.#', // 10: 中央暗黑巫师圣殿
  '#.#.##.###.#......#.###.##.#.#', // 11
  '#...s....#.#k....k#.#....s...#', // 12
  '###.##.###.#......#.###.##.###', // 13
  '#g..g#...#.#..##..#.#...#b..b#', // 14: 西侧史莱姆室 | 东侧蝙蝠室
  '#..g.B.s.#....ss....#.s.B.b..#', // 15: 蓝门连接东西两翼
  '#r..r#...###..##..###...#b..b#', // 16
  '#g..r#.#......##......#.#..b.#', // 17
  '######.#.###..##..###.#.######', // 18: 东西两翼单格通道入口
  '#s..p..p.#.R..pP..R.#.3..P..s#', // 19: 中央双红门药水补给室
  '#.##.###.#.##....##.#.###.##.#', // 20
  '#3.1.2.#.#....##....#.#.1..2.#', // 21
  '#2...2.#.####.##.####.#....1.#', // 22: 单格宽走廊网络
  '######.#.#....##....#.#.######', // 23
  '#a..d#...#.##.##.##.#...#a..d#', // 24: 左下武器库 | 右下宝库
  '#.S..Y.2......1......2..R.S..#', // 25: 下层主干单格走廊
  '#d..a#....####G#####....#d..H#', // 26: 铁栅门镇守主入口
  '#....#..###...vv...###..#....#', // 27: 下楼入口大厅 (14..15)
  '#1.p.#......#....#......#.p.1#', // 28
  '##############################', // 29
];

export function createDefaultMap(): TileCode[][] {
  return RAW_LAYOUT_30X30.map((row) => {
    const padded = row.padEnd(GRID_SIZE, '#').slice(0, GRID_SIZE);
    return Array.from(padded) as TileCode[];
  });
}

export interface MapStats {
  walls: number;
  floors: number;
  doors: number;
  stairs: number;
  monsters: number;
  items: number;
  corridorCells: number;
}

export function computeMapStats(grid: TileCode[][]): MapStats {
  const stats: MapStats = {
    walls: 0,
    floors: 0,
    doors: 0,
    stairs: 0,
    monsters: 0,
    items: 0,
    corridorCells: 0,
  };

  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const code = grid[r][c];
      const meta = TILE_META[code];
      if (!meta) continue;
      if (code === '#') stats.walls++;
      else if (code === '.') {
        stats.floors++;
        // Check if single-tile-wide corridor (bounded on opposite sides by walls)
        const n = r > 0 && grid[r - 1][c] === '#';
        const s = r < GRID_SIZE - 1 && grid[r + 1][c] === '#';
        const w = c > 0 && grid[r][c - 1] === '#';
        const e = c < GRID_SIZE - 1 && grid[r][c + 1] === '#';
        if ((n && s) || (w && e)) stats.corridorCells++;
      } else if (meta.category === 'door') stats.doors++;
      else if (meta.category === 'stairs') stats.stairs++;
      else if (meta.category === 'monster') stats.monsters++;
      else if (meta.category === 'item') stats.items++;
    }
  }
  return stats;
}
