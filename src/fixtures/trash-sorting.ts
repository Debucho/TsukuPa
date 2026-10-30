import type { GameDefinition } from "../schemas/game.js";

// ドット絵フレームヘルパー
function createPattern(fillChar: string, fillArea: { char: string; start: number; end: number }[]): string {
  const chars = fillChar.repeat(1024).split("");
  fillArea.forEach((p) => {
    for (let i = p.start; i < Math.min(p.end, 1024); i++) {
      chars[i] = p.char;
    }
  });
  return chars.join("");
}

// ゴミ（空き缶）スプライト (32x32)
const trashFrame = createPattern("0", [
  { char: "3", start: 250, end: 750 }, // 水色アルミ缶
  { char: "1", start: 300, end: 320 }, // 飲み口
]);

// ゴミ箱スプライト (32x32)
const trashcanFrame = createPattern("0", [
  { char: "9", start: 150, end: 200 }, // フタ
  { char: "8", start: 220, end: 850 }, // ゴミ箱本体
]);

export const trashSortingGame: GameDefinition = {
  metadata: {
    id: "game_trash_sorting",
    title: "ゴミ箱シュート！",
    author: "EcoMaster",
    description: "ゴミをドラッグしてゴミ箱へシュート！",
    timeLimitSeconds: 10,
    backgroundColor: "#2c3e50",
    screen: { width: 480, height: 270 },
    version: "1.0.0",
  },
  assets: {
    sprites: [
      {
        id: "spr_trash",
        name: "Can Trash",
        width: 32,
        height: 32,
        palette: [
          "#00000000",
          "#2c3e50",
          "#ecf0f1",
          "#3498db",
          "#e74c3c",
        ],
        frames: [trashFrame],
        frameRate: 1,
      },
      {
        id: "spr_trashcan",
        name: "Dust Box",
        width: 32,
        height: 32,
        palette: [
          "#00000000",
          "#34495e",
          "#7f8c8d",
          "#bdc3c7",
          "#27ae60",
          "#2ecc71",
          "#e67e22",
          "#f1c40f",
          "#16a085",
          "#1abc9c",
        ],
        frames: [trashcanFrame],
        frameRate: 1,
      },
    ],
    soundEffects: [
      {
        id: "se_grab",
        name: "Grab Sound",
        waveType: "triangle",
        frequency: 240,
        duration: 0.05,
        frequencyChange: 100,
        volume: 0.5,
        decay: 0.05,
      },
      {
        id: "se_drop_success",
        name: "Bin Drop Sound",
        waveType: "square",
        frequency: 520,
        duration: 0.18,
        frequencyChange: -300,
        volume: 0.7,
        decay: 0.1,
      },
      {
        id: "se_cheer",
        name: "Cheer Fanfare",
        waveType: "triangle",
        frequency: 880,
        duration: 0.4,
        frequencyChange: 200,
        volume: 0.8,
        decay: 0.15,
      },
    ],
    bgm: {
      title: "Clean Up March",
      bpm: 128,
      measures: 8,
      tracks: {
        lead: [
          { step: 0, note: 65, length: 2, velocity: 0.8 },
          { step: 4, note: 67, length: 2, velocity: 0.8 },
          { step: 8, note: 69, length: 4, velocity: 0.9 },
        ],
        bass: [
          { step: 0, note: 41, length: 4, velocity: 0.7 },
          { step: 8, note: 45, length: 4, velocity: 0.7 },
        ],
        percussion: [
          // 36=キック 38=スネア 42=ハイハット
          { step: 0, note: 36, length: 1, velocity: 0.5 },
          { step: 4, note: 42, length: 1, velocity: 0.3 },
          { step: 8, note: 38, length: 1, velocity: 0.4 },
          { step: 12, note: 42, length: 1, velocity: 0.3 },
        ],
      },
    },
  },
  counters: [
    {
      id: "cnt_trash",
      label: "のこりのゴミ",
      initialValue: 1,
      min: 0,
      max: 1,
      visible: true,
    },
  ],
  objects: [
    {
      id: "obj_trash",
      name: "Empty Can",
      x: 100,
      y: 135,
      width: 32,
      height: 32,
      visible: true,
      spriteId: "spr_trash",
      collider: {
        offsetX: 0,
        offsetY: 0,
        width: 32,
        height: 32,
        isTrigger: true,
      },
      localCounter: 0,
      layer: 20,
    },
    {
      id: "obj_trashcan",
      name: "Dust Box Target",
      x: 360,
      y: 135,
      width: 48,
      height: 48,
      visible: true,
      spriteId: "spr_trashcan",
      collider: {
        offsetX: 0,
        offsetY: 0,
        width: 48,
        height: 48,
        isTrigger: true,
      },
      localCounter: 0,
      layer: 10,
    },
  ],
  events: [
    {
      id: "ev_drag_trash",
      name: "ゴミをドラッグ移動する",
      targetObjectId: "obj_trash",
      trigger: {
        type: "DRAGGING",
      },
      conditions: [],
      actions: [
        {
          type: "MOVE",
          targetObjectId: "obj_trash",
          movement: {
            moveType: "HOMING",
            targetId: "MOUSE",
            speed: 10,
          },
        },
      ],
    },
    {
      id: "ev_drop_into_bin",
      name: "ゴミ箱へドロップ成功時",
      targetObjectId: "obj_trash",
      trigger: {
        type: "DROP",
        withObjectId: "obj_trashcan",
      },
      conditions: [],
      actions: [
        {
          type: "SET_VISIBILITY",
          targetObjectId: "obj_trash",
          visible: false,
        },
        {
          type: "PLAY_SE",
          soundId: "se_drop_success",
        },
        {
          type: "MODIFY_COUNTER",
          counterId: "cnt_trash",
          operation: "SUB",
          value: 1,
        },
        {
          type: "GAME_CLEAR",
          message: "ナイスポイ！",
        },
      ],
    },
  ],
  rules: {
    instruction: "ごみを すてろ！",
    timeUpRule: {
      type: "TIMEOUT_FAIL",
    },
    clearSoundId: "se_cheer",
  },
  editor: {
    nodePositions: [
      { id: "obj_trash", x: 80, y: 120 },
      { id: "obj_trashcan", x: 80, y: 260 },
      { id: "ev_drag_trash", x: 320, y: 100 },
      { id: "ev_drop_into_bin", x: 320, y: 220 },
    ],
    viewport: { x: 0, y: 0, zoom: 1 },
    lastActiveMode: "node",
  },
};
