import { describe, it, expect, vi } from "vitest";
import { watermelonBashGame } from "../src/fixtures/watermelon-bash.js";
import { trashSortingGame } from "../src/fixtures/trash-sorting.js";
import { dodgeRockGame } from "../src/fixtures/dodge-rock.js";
import { LogicEvaluator, type EvaluatorContext } from "../src/runtime/engine/evaluator.js";
import type { InputState, RuntimeGameObject } from "../src/runtime/types.js";
import type { Counter } from "../src/schemas/counter.js";

describe("Runtime Logic Evaluator Tests", () => {
  it("Watermelon Bash: increments counter on MOUSE_DOWN and clears on 10 clicks", () => {
    const game = watermelonBashGame;
    const targetObj = game.objects[0];
    if (!targetObj) throw new Error("Target object not found");

    const runtimeObj: RuntimeGameObject = {
      ...targetObj,
      currentFrameIndex: 0,
      frameTimer: 0,
      scaleX: 1,
      scaleY: 1,
      isDragging: false,
    };

    const objects = new Map<string, RuntimeGameObject>();
    objects.set(runtimeObj.id, runtimeObj);

    const counterConfig = game.counters[0] as Counter;
    const counters = new Map<string, { value: number; config: Counter }>();
    counters.set("cnt_clicks", { value: 0, config: counterConfig });

    let clearCalled = false;
    let playedSound: string | null = null;

    const input: InputState = {
      x: runtimeObj.x,
      y: runtimeObj.y,
      isDown: true,
      wasDown: false,
      downThisFrame: true,
      upThisFrame: false,
      draggedObjectId: null,
      dragOffsetX: 0,
      dragOffsetY: 0,
    };

    const ctx: EvaluatorContext = {
      objects,
      counters,
      input,
      isGameStartFrame: false,
      onPlaySE: (id) => {
        playedSound = id;
      },
      onGameClear: () => {
        clearCalled = true;
      },
      onGameFail: () => {},
    };

    // 1回目のクリック
    LogicEvaluator.evaluateFrame(game.events, ctx);
    expect(counters.get("cnt_clicks")?.value).toBe(1);
    expect(playedSound).toBe("se_hit");
    expect(clearCalled).toBe(false);

    // 9回追加クリック（計10回）
    for (let i = 2; i <= 10; i++) {
      LogicEvaluator.evaluateFrame(game.events, ctx);
    }

    expect(counters.get("cnt_clicks")?.value).toBe(10);
    expect(clearCalled).toBe(true);
    expect(playedSound).toBe("se_break");
  });

  it("Trash Sorting: clears when trash is dropped onto trashcan", () => {
    const game = trashSortingGame;
    const trashObj = game.objects.find((o) => o.id === "obj_trash");
    const canObj = game.objects.find((o) => o.id === "obj_trashcan");
    if (!trashObj || !canObj) throw new Error("Objects not found");

    const runtimeTrash: RuntimeGameObject = {
      ...trashObj,
      currentFrameIndex: 0,
      frameTimer: 0,
      scaleX: 1,
      scaleY: 1,
      isDragging: true,
      // ゴミ箱の座標へ移動
      x: canObj.x,
      y: canObj.y,
    };

    const runtimeCan: RuntimeGameObject = {
      ...canObj,
      currentFrameIndex: 0,
      frameTimer: 0,
      scaleX: 1,
      scaleY: 1,
      isDragging: false,
    };

    const objects = new Map<string, RuntimeGameObject>();
    objects.set(runtimeTrash.id, runtimeTrash);
    objects.set(runtimeCan.id, runtimeCan);

    const counters = new Map<string, { value: number; config: Counter }>();
    counters.set("cnt_trash", { value: 1, config: game.counters[0] as Counter });

    let clearCalled = false;

    // ドロップした瞬間（upThisFrame = true）
    const input: InputState = {
      x: canObj.x,
      y: canObj.y,
      isDown: false,
      wasDown: true,
      downThisFrame: false,
      upThisFrame: true,
      draggedObjectId: "obj_trash",
      dragOffsetX: 0,
      dragOffsetY: 0,
    };

    const ctx: EvaluatorContext = {
      objects,
      counters,
      input,
      isGameStartFrame: false,
      onPlaySE: () => {},
      onGameClear: () => {
        clearCalled = true;
      },
      onGameFail: () => {},
    };

    LogicEvaluator.evaluateFrame(game.events, ctx);
    expect(clearCalled).toBe(true);
    expect(runtimeTrash.visible).toBe(false);
    expect(counters.get("cnt_trash")?.value).toBe(0);
  });

  it("Dodge Rock: triggers GAME_FAIL on collision with falling rock", () => {
    const game = dodgeRockGame;
    const playerObj = game.objects.find((o) => o.id === "obj_player");
    const rockObj = game.objects.find((o) => o.id === "obj_rock_1");
    if (!playerObj || !rockObj) throw new Error("Objects not found");

    const runtimePlayer: RuntimeGameObject = {
      ...playerObj,
      currentFrameIndex: 0,
      frameTimer: 0,
      scaleX: 1,
      scaleY: 1,
      isDragging: false,
    };

    const runtimeRock: RuntimeGameObject = {
      ...rockObj,
      x: runtimePlayer.x, // プレイヤーと重なる位置に落下
      y: runtimePlayer.y,
      currentFrameIndex: 0,
      frameTimer: 0,
      scaleX: 1,
      scaleY: 1,
      isDragging: false,
    };

    const objects = new Map<string, RuntimeGameObject>();
    objects.set(runtimePlayer.id, runtimePlayer);
    objects.set(runtimeRock.id, runtimeRock);

    const counters = new Map<string, { value: number; config: Counter }>();

    let failCalled = false;
    let failMsg = "";

    const input: InputState = {
      x: 0,
      y: 0,
      isDown: false,
      wasDown: false,
      downThisFrame: false,
      upThisFrame: false,
      draggedObjectId: null,
      dragOffsetX: 0,
      dragOffsetY: 0,
    };

    const ctx: EvaluatorContext = {
      objects,
      counters,
      input,
      isGameStartFrame: false,
      onPlaySE: () => {},
      onGameClear: () => {},
      onGameFail: (msg) => {
        failCalled = true;
        failMsg = msg || "";
      },
    };

    LogicEvaluator.evaluateFrame(game.events, ctx);
    expect(failCalled).toBe(true);
    expect(failMsg).toBe("いわに あたった！");
  });
});
