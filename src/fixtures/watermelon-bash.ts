import type { GameDefinition } from "../schemas/game.js";

// 32x32 = 1024文字のシンプルなドット絵フレーム生成ユーティリティ
function createSimpleSpriteData(fillChar = "0", pattern?: { char: string; start: number; end: number }[]): string {
  const chars = fillChar.repeat(1024).split("");
  if (pattern) {
    pattern.forEach((p) => {
      for (let i = p.start; i < Math.min(p.end, 1024); i++) {
        chars[i] = p.char;
      }
    });
  }
  return chars.join("");
}

// スイカの通常、ヒビ、割れフレーム (32x32)
const frame0 = createSimpleSpriteData("0", [
  { char: "4", start: 200, end: 800 }, // 緑のスイカ外殻
  { char: "2", start: 300, end: 700 }, // 赤い果肉
  { char: "1", start: 450, end: 460 }, // 種
  { char: "1", start: 550, end: 560 }, // 種
]);
const frame1 = createSimpleSpriteData("0", [
  { char: "4", start: 200, end: 800 },
  { char: "2", start: 300, end: 700 },
  { char: "0", start: 400, end: 600 }, // 中央にヒビ
]);
const frame2 = createSimpleSpriteData("0", [
  { char: "4", start: 100, end: 400 }, // 左に割れ
  { char: "4", start: 600, end: 900 }, // 右に割れ
  { char: "2", start: 150, end: 350 },
  { char: "2", start: 650, end: 850 },
]);

export const watermelonBashGame: GameDefinition = {
  metadata: {
    id: "game_watermelon_bash",
    title: "スイカ割りクラッシュ！",
    author: "OreMaster",
    description: "10秒以内にスイカを10回クリックして割れ！",
    timeLimitSeconds: 10,
    backgroundColor: "#162447",
    screen: { width: 480, height: 270 },
    version: "1.0.0",
  },
  assets: {
    sprites: [
      {
        id: "spr_watermelon",
        name: "Suika",
        width: 32,
        height: 32,
        palette: [
          "#00000000", // 0: 透明
          "#000000",   // 1: 種（黒）
          "#e74c3c",   // 2: 果肉（赤）
          "#2ecc71",   // 3: 縞模様（黄緑）
          "#27ae60",   // 4: 果皮（濃緑）
        ],
        frames: [frame0, frame1, frame2],
        frameRate: 4,
      },
    ],
    soundEffects: [
      {
        id: "se_hit",
        name: "Hit SE",
        waveType: "square",
        frequency: 320,
        duration: 0.08,
        frequencyChange: -200,
        volume: 0.6,
        decay: 0.05,
      },
      {
        id: "se_break",
        name: "Break Clear SE",
        waveType: "triangle",
        frequency: 600,
        duration: 0.5,
        frequencyChange: 400,
        volume: 0.8,
        decay: 0.2,
      },
    ],
    bgm: {
      title: "スイカ割りクラッシュ！",
      bpm: 150,
      measures: 8,
      tracks: {
        lead: [
          { step: 0, note: 60, length: 2, velocity: 0.8 },
          { step: 4, note: 64, length: 2, velocity: 0.8 },
          { step: 8, note: 67, length: 2, velocity: 0.8 },
          { step: 12, note: 72, length: 4, velocity: 0.9 },
        ],
        bass: [
          { step: 0, note: 36, length: 4, velocity: 0.7 },
          { step: 8, note: 43, length: 4, velocity: 0.7 },
        ],
        percussion: [
          // 36=キック 38=スネア 42=ハイハット
          { step: 0, note: 36, length: 1, velocity: 0.6 },
          { step: 2, note: 42, length: 1, velocity: 0.3 },
          { step: 4, note: 38, length: 1, velocity: 0.5 },
          { step: 6, note: 42, length: 1, velocity: 0.3 },
          { step: 8, note: 36, length: 1, velocity: 0.6 },
          { step: 10, note: 42, length: 1, velocity: 0.3 },
          { step: 12, note: 38, length: 1, velocity: 0.5 },
          { step: 14, note: 42, length: 1, velocity: 0.3 },
        ],
      },
    },
  },
  counters: [
    {
      id: "cnt_clicks",
      label: "たたいた数",
      initialValue: 0,
      min: 0,
      max: 10,
      visible: true,
    },
  ],
  objects: [
    {
      id: "obj_watermelon",
      name: "Watermelon",
      x: 240,
      y: 135,
      width: 64,
      height: 64,
      visible: true,
      spriteId: "spr_watermelon",
      collider: {
        offsetX: 0,
        offsetY: 0,
        width: 64,
        height: 64,
        isTrigger: true,
      },
      localCounter: 0,
      layer: 10,
    },
  ],
  events: [
    {
      id: "ev_suika_init",
      name: "開始時は無傷のスイカで固定",
      targetObjectId: null,
      trigger: {
        type: "GAME_START",
      },
      conditions: [],
      actions: [
        {
          type: "CHANGE_ANIMATION",
          targetObjectId: "obj_watermelon",
          frameIndex: 0,
        },
      ],
    },
    {
      id: "ev_click_suika",
      name: "スイカをクリックした時",
      targetObjectId: "obj_watermelon",
      trigger: {
        type: "MOUSE_DOWN",
      },
      conditions: [],
      actions: [
        {
          type: "PLAY_SE",
          soundId: "se_hit",
        },
        {
          type: "MODIFY_COUNTER",
          counterId: "cnt_clicks",
          operation: "ADD",
          value: 1,
        },
      ],
    },
    {
      id: "ev_crack_stage1",
      name: "4回叩いたらヒビが入る",
      targetObjectId: null,
      trigger: {
        type: "COUNTER_REACHED",
        counterId: "cnt_clicks",
        targetValue: 4,
      },
      conditions: [],
      actions: [
        {
          type: "CHANGE_ANIMATION",
          targetObjectId: "obj_watermelon",
          frameIndex: 1,
        },
      ],
    },
    {
      id: "ev_crack_stage2",
      name: "8回叩いたら大ヒビ",
      targetObjectId: null,
      trigger: {
        type: "COUNTER_REACHED",
        counterId: "cnt_clicks",
        targetValue: 8,
      },
      conditions: [],
      actions: [
        {
          type: "CHANGE_ANIMATION",
          targetObjectId: "obj_watermelon",
          frameIndex: 2,
        },
      ],
    },
    {
      id: "ev_suika_clear",
      name: "10回叩いたら粉砕クリア",
      targetObjectId: null,
      trigger: {
        type: "COUNTER_REACHED",
        counterId: "cnt_clicks",
        targetValue: 10,
      },
      conditions: [],
      actions: [
        {
          type: "PLAY_SE",
          soundId: "se_break",
        },
        {
          type: "GAME_CLEAR",
          message: "スイカわり だいせいこう！",
        },
      ],
    },
  ],
  rules: {
    instruction: "10かい たたけ！",
    timeUpRule: {
      type: "TIMEOUT_FAIL",
    },
    clearSoundId: "se_break",
  },
  editor: {
    nodePositions: [
      { id: "obj_watermelon", x: 100, y: 150 },
      { id: "ev_suika_init", x: 300, y: 0 },
      { id: "ev_click_suika", x: 300, y: 100 },
      { id: "ev_crack_stage1", x: 300, y: 220 },
      { id: "ev_crack_stage2", x: 300, y: 340 },
      { id: "ev_suika_clear", x: 520, y: 220 },
    ],
    viewport: { x: 0, y: 0, zoom: 1 },
    lastActiveMode: "list",
  },
};
