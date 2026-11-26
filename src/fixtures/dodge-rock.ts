import type { GameDefinition } from "../schemas/game.js";

function createPattern(fillChar: string, fillArea: { char: string; start: number; end: number }[]): string {
  const chars = fillChar.repeat(1024).split("");
  fillArea.forEach((p) => {
    for (let i = p.start; i < Math.min(p.end, 1024); i++) {
      chars[i] = p.char;
    }
  });
  return chars.join("");
}

// ヒーロースプライト (32x32)
const heroFrame = createPattern("0", [
  { char: "5", start: 200, end: 400 }, // 顔/体
  { char: "3", start: 400, end: 700 }, // 服
  { char: "1", start: 280, end: 290 }, // 目
  { char: "1", start: 310, end: 320 }, // 目
]);

// 隕石/岩スプライト (32x32)
const rockFrame = createPattern("0", [
  { char: "9", start: 100, end: 900 }, // ごつごつした外岩
  { char: "8", start: 200, end: 750 }, // 内部
  { char: "6", start: 400, end: 500 }, // クレーター
]);

export const dodgeRockGame: GameDefinition = {
  metadata: {
    id: "game_dodge_rock",
    title: "メテオフォールサバイバル！",
    author: "ActionMaster",
    description: "落ちてくる巨岩を避けて10秒間生き残れ！",
    timeLimitSeconds: 10,
    backgroundColor: "#1b1b2f",
    screen: { width: 480, height: 270 },
    version: "1.0.0",
  },
  assets: {
    sprites: [
      {
        id: "spr_hero",
        name: "Hero Runner",
        width: 32,
        height: 32,
        palette: [
          "#00000000",
          "#000000",
          "#ffffff",
          "#3498db",
          "#e74c3c",
          "#f1c40f",
        ],
        frames: [heroFrame],
        frameRate: 6,
      },
      {
        id: "spr_rock",
        name: "Falling Rock",
        width: 32,
        height: 32,
        palette: [
          "#00000000",
          "#2c3e50",
          "#7f8c8d",
          "#95a5a6",
          "#bdc3c7",
          "#e67e22",
          "#d35400",
          "#c0392b",
          "#795548",
          "#4e342e",
        ],
        frames: [rockFrame],
        frameRate: 1,
      },
    ],
    soundEffects: [
      {
        id: "se_boom",
        name: "Crash Explosion",
        waveType: "noise",
        frequency: 180,
        duration: 0.6,
        frequencyChange: -100,
        volume: 0.9,
        decay: 0.4,
      },
      {
        id: "se_victory",
        name: "Survive Victory",
        waveType: "triangle",
        frequency: 660,
        duration: 0.8,
        frequencyChange: 150,
        volume: 0.8,
        decay: 0.25,
      },
    ],
    bgm: {
      title: "メテオフォールサバイバル！",
      bpm: 160,
      measures: 8,
      tracks: {
        lead: [
          { step: 0, note: 60, length: 1, velocity: 0.9 },
          { step: 2, note: 63, length: 1, velocity: 0.9 },
          { step: 4, note: 65, length: 1, velocity: 0.9 },
          { step: 6, note: 66, length: 2, velocity: 0.9 },
        ],
        bass: [
          { step: 0, note: 36, length: 2, velocity: 0.8 },
          { step: 4, note: 36, length: 2, velocity: 0.8 },
        ],
        percussion: [
          // 36=キック 38=スネア 42=ハイハット
          { step: 0, note: 36, length: 1, velocity: 0.6 },
          { step: 0, note: 42, length: 1, velocity: 0.3 },
          { step: 2, note: 38, length: 1, velocity: 0.5 },
          { step: 2, note: 42, length: 1, velocity: 0.3 },
          { step: 4, note: 36, length: 1, velocity: 0.6 },
          { step: 4, note: 42, length: 1, velocity: 0.3 },
          { step: 6, note: 38, length: 1, velocity: 0.5 },
          { step: 6, note: 42, length: 1, velocity: 0.3 },
        ],
      },
    },
  },
  counters: [
    {
      id: "cnt_time_survived",
      label: "生存タイム",
      initialValue: 0,
      min: 0,
      max: 10,
      visible: true,
    },
  ],
  objects: [
    {
      id: "obj_player",
      name: "Player",
      x: 240,
      y: 220,
      width: 32,
      height: 32,
      visible: true,
      spriteId: "spr_hero",
      collider: {
        offsetX: 4,
        offsetY: 4,
        width: 24,
        height: 24,
        isTrigger: true,
      },
      localCounter: 0,
      layer: 20,
    },
    {
      id: "obj_rock_1",
      name: "Rock Alpha",
      x: 120,
      y: 0,
      width: 36,
      height: 36,
      visible: true,
      spriteId: "spr_rock",
      collider: {
        offsetX: 2,
        offsetY: 2,
        width: 32,
        height: 32,
        isTrigger: true,
      },
      localCounter: 0,
      layer: 10,
    },
    {
      id: "obj_rock_2",
      name: "Rock Beta",
      x: 340,
      y: 0,
      width: 36,
      height: 36,
      visible: true,
      spriteId: "spr_rock",
      collider: {
        offsetX: 2,
        offsetY: 2,
        width: 32,
        height: 32,
        isTrigger: true,
      },
      localCounter: 0,
      layer: 10,
    },
    {
      id: "obj_rock_3",
      name: "Rock Gamma",
      x: 240,
      y: 0,
      width: 36,
      height: 36,
      visible: true,
      spriteId: "spr_rock",
      collider: {
        offsetX: 2,
        offsetY: 2,
        width: 32,
        height: 32,
        isTrigger: true,
      },
      localCounter: 0,
      layer: 10,
    },
  ],
  events: [
    {
      id: "ev_rock1_fall",
      name: "岩1の常時落下",
      targetObjectId: "obj_rock_1",
      trigger: {
        type: "TICK",
      },
      conditions: [],
      actions: [
        {
          type: "MOVE",
          targetObjectId: "obj_rock_1",
          movement: {
            moveType: "LINEAR",
            speed: 4,
            angleDeg: 90, // 下向き
            wrap: true, // 画面下に抜けたらランダムなX位置で上から再落下
          },
        },
      ],
    },
    {
      id: "ev_rock2_fall",
      name: "岩2の常時落下",
      targetObjectId: "obj_rock_2",
      trigger: {
        type: "TICK",
      },
      conditions: [],
      actions: [
        {
          type: "MOVE",
          targetObjectId: "obj_rock_2",
          movement: {
            moveType: "LINEAR",
            speed: 5,
            angleDeg: 90, // 下向き
            wrap: true, // 画面下に抜けたらランダムなX位置で上から再落下
          },
        },
      ],
    },
    {
      id: "ev_rock3_fall",
      name: "岩3の常時落下",
      targetObjectId: "obj_rock_3",
      trigger: {
        type: "TICK",
      },
      conditions: [],
      actions: [
        {
          type: "MOVE",
          targetObjectId: "obj_rock_3",
          movement: {
            moveType: "LINEAR",
            speed: 3,
            angleDeg: 90, // 下向き
            wrap: true, // 画面下に抜けたらランダムなX位置で上から再落下
          },
        },
      ],
    },
    {
      id: "ev_player_mouse_follow",
      name: "プレイヤーが常にマウスカーソルに追従",
      targetObjectId: "obj_player",
      trigger: {
        type: "TICK",
      },
      conditions: [],
      actions: [
        {
          type: "MOVE",
          targetObjectId: "obj_player",
          movement: {
            moveType: "HOMING",
            targetId: "MOUSE",
            speed: 100,
          },
        },
      ],
    },
    {
      id: "ev_hit_rock1",
      name: "岩1に直撃した時",
      targetObjectId: "obj_player",
      trigger: {
        type: "COLLISION",
        withObjectId: "obj_rock_1",
      },
      conditions: [],
      actions: [
        {
          type: "PLAY_SE",
          soundId: "se_boom",
        },
        {
          type: "GAME_FAIL",
          message: "いわに あたった！",
        },
      ],
    },
    {
      id: "ev_hit_rock2",
      name: "岩2に直撃した時",
      targetObjectId: "obj_player",
      trigger: {
        type: "COLLISION",
        withObjectId: "obj_rock_2",
      },
      conditions: [],
      actions: [
        {
          type: "PLAY_SE",
          soundId: "se_boom",
        },
        {
          type: "GAME_FAIL",
          message: "いわに あたった！",
        },
      ],
    },
    {
      id: "ev_hit_rock3",
      name: "岩3に直撃した時",
      targetObjectId: "obj_player",
      trigger: {
        type: "COLLISION",
        withObjectId: "obj_rock_3",
      },
      conditions: [],
      actions: [
        {
          type: "PLAY_SE",
          soundId: "se_boom",
        },
        {
          type: "GAME_FAIL",
          message: "いわに あたった！",
        },
      ],
    },
  ],
  rules: {
    instruction: "いわを さけろ！",
    timeUpRule: {
      type: "TIMEOUT_CLEAR", // 10秒耐えきったら勝ち！
    },
    clearSoundId: "se_victory",
    failSoundId: "se_boom",
  },
  editor: {
    nodePositions: [
      { id: "obj_player", x: 100, y: 150 },
      { id: "obj_rock_1", x: 100, y: 300 },
      { id: "obj_rock_2", x: 100, y: 420 },
      { id: "obj_rock_3", x: 100, y: 540 },
      { id: "ev_player_mouse_follow", x: 340, y: 120 },
      { id: "ev_hit_rock1", x: 340, y: 240 },
      { id: "ev_hit_rock2", x: 340, y: 360 },
      { id: "ev_hit_rock3", x: 340, y: 480 },
    ],
    viewport: { x: 0, y: 0, zoom: 1 },
    lastActiveMode: "node",
  },
};
