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

    // プレイヤーはマウスに追従するため、マウスはプレイヤー位置にある想定
    const input: InputState = {
      x: runtimePlayer.x,
      y: runtimePlayer.y,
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

describe("Spec conformance fixes", () => {
  it("converts CSS pointer coordinates to logical coordinates regardless of buffer size", async () => {
    const { InputDispatcher } = await import("../src/runtime/input/input.js");
    // 表示 811x456 (CSS) / バッファ 960x540 でも中心は (240,135)
    const c = InputDispatcher.clientToLogical(811 / 2, 456 / 2, 811, 456, 960, 540);
    expect(c.x).toBeCloseTo(240, 0);
    expect(c.y).toBeCloseTo(135, 0);
    // バッファが表示より大きい (高DPI) 場合も左上と右下が一致
    const tl = InputDispatcher.clientToLogical(0, 0, 800, 450, 1600, 900);
    const br = InputDispatcher.clientToLogical(800, 450, 800, 450, 1600, 900);
    expect([tl.x, tl.y]).toEqual([0, 0]);
    expect([br.x, br.y]).toEqual([480, 270]);
  });

  it("uses integer scaling with letterbox when the display is large enough", async () => {
    const { PixelArtRenderer } = await import("../src/runtime/graphics/renderer.js");
    const v = PixelArtRenderer.computeViewport(1622, 912);
    expect(v.scale).toBe(3);
    expect(v.destW).toBe(1440);
    expect(v.destX).toBe(91);
  });

  it("fires COUNTER_REACHED only once when the target value is reached", () => {
    const counters = new Map<string, { value: number; config: Counter }>();
    counters.set("c", { value: 0, config: { id: "c", label: "c", initialValue: 0, min: 0, max: 99, visible: true } });
    let fired = 0;
    const ctx: EvaluatorContext = {
      objects: new Map(),
      counters,
      counterReachedState: new Map(),
      input: { x: 0, y: 0, isDown: false, wasDown: false, downThisFrame: false, upThisFrame: false, draggedObjectId: null, dragOffsetX: 0, dragOffsetY: 0 },
      isGameStartFrame: false,
      onPlaySE: () => {},
      onGameClear: () => { fired++; },
      onGameFail: () => {},
    };
    const ev = { id: "e", name: "e", targetObjectId: null, trigger: { type: "COUNTER_REACHED" as const, counterId: "c", targetValue: 3 }, conditions: [], actions: [{ type: "GAME_CLEAR" as const }] };
    LogicEvaluator.evaluateFrame([ev], ctx);
    counters.get("c")!.value = 3;
    for (let i = 0; i < 5; i++) LogicEvaluator.evaluateFrame([ev], ctx);
    expect(fired).toBe(1);
  });

  it("CHANGE_ANIMATION locks the frame and LINEAR wrap respawns objects above the screen", () => {
    const obj: RuntimeGameObject = {
      id: "o", name: "o", x: 100, y: 300, width: 32, height: 32, visible: true, spriteId: "s",
      currentFrameIndex: 0, frameTimer: 0, scaleX: 1, scaleY: 1, localCounter: 0, layer: 10,
      collider: { offsetX: 0, offsetY: 0, width: 32, height: 32, isTrigger: true }, isDragging: false,
    };
    const ctx: EvaluatorContext = {
      objects: new Map([["o", obj]]),
      counters: new Map(),
      input: { x: 0, y: 0, isDown: false, wasDown: false, downThisFrame: false, upThisFrame: false, draggedObjectId: null, dragOffsetX: 0, dragOffsetY: 0 },
      isGameStartFrame: false,
      onPlaySE: () => {}, onGameClear: () => {}, onGameFail: () => {},
    };
    LogicEvaluator.evaluateFrame([{
      id: "e", name: "e", targetObjectId: null, trigger: { type: "TICK" }, conditions: [],
      actions: [
        { type: "CHANGE_ANIMATION", targetObjectId: "o", frameIndex: 2 },
        { type: "MOVE", targetObjectId: "o", movement: { moveType: "LINEAR", speed: 4, angleDeg: 90, wrap: true } },
      ],
    }], ctx);
    expect(obj.currentFrameIndex).toBe(2);
    expect(obj.animationLocked).toBe(true);
    expect(obj.y).toBeLessThan(0);
    expect(obj.x).toBeGreaterThanOrEqual(16);
    expect(obj.x).toBeLessThanOrEqual(464);
  });

  it("round-trips games through the #game= share hash (and accepts legacy bare hashes)", async () => {
    const { buildShareHash, parseGameFromHash, compressGameToUrlSafe } = await import("../src/serializer/index.js");
    const hash = buildShareHash(dodgeRockGame);
    expect(hash.startsWith("#game=")).toBe(true);
    expect(parseGameFromHash(hash)?.metadata.id).toBe(dodgeRockGame.metadata.id);
    expect(parseGameFromHash("#" + compressGameToUrlSafe(trashSortingGame))?.metadata.id).toBe(trashSortingGame.metadata.id);
    expect(parseGameFromHash("#")).toBeNull();
  });
});

describe("ドラッグできるオブジェクト", () => {
  const makeObj = (id: string, layer: number, x = 100, y = 100): RuntimeGameObject => ({
    id,
    name: id,
    x,
    y,
    width: 32,
    height: 32,
    visible: true,
    spriteId: "spr",
    currentFrameIndex: 0,
    frameTimer: 0,
    scaleX: 1,
    scaleY: 1,
    localCounter: 0,
    layer,
    collider: { offsetX: 0, offsetY: 0, width: 32, height: 32, isTrigger: true },
    isDragging: false,
  });

  /** 指定位置を押した1フレームを進め、ドラッグを始めたオブジェクトのIDを返す */
  async function pressAt(objects: RuntimeGameObject[], draggable: ReadonlySet<string> | undefined, x = 100, y = 100) {
    const { InputDispatcher } = await import("../src/runtime/input/input.js");
    const input = new InputDispatcher() as unknown as {
      pendingPointerX: number;
      pendingPointerY: number;
      pendingDown: boolean;
      updateFrame: (o: RuntimeGameObject[], d?: ReadonlySet<string>) => InputState;
    };
    input.pendingPointerX = x;
    input.pendingPointerY = y;
    input.pendingDown = true;
    return input.updateFrame(objects, draggable).draggedObjectId;
  }

  it("DRAGGING か DROP のイベントの対象だけをドラッグできるものとして集める", async () => {
    const { collectDraggableObjectIds } = await import("../src/runtime/input/input.js");
    expect([...collectDraggableObjectIds(trashSortingGame.events)]).toEqual(["obj_trash"]);
    expect([...collectDraggableObjectIds(watermelonBashGame.events)]).toEqual([]);
    expect([...collectDraggableObjectIds(dodgeRockGame.events)]).toEqual([]);
  });

  it("ドラッグできないオブジェクトは押してもつかまない", async () => {
    const obj = makeObj("obj_a", 10);
    expect(await pressAt([obj], new Set())).toBeNull();
    expect(obj.isDragging).toBe(false);
    expect(await pressAt([obj], new Set(["obj_a"]))).toBe("obj_a");
  });

  it("前面のオブジェクトがドラッグできないなら、後ろのドラッグできるオブジェクトもつかまない", async () => {
    const back = makeObj("obj_back", 10);
    const front = makeObj("obj_front", 20);
    expect(await pressAt([back, front], new Set(["obj_back"]))).toBeNull();
  });

  it("一覧を渡さないときは従来どおりどれでもつかむ", async () => {
    expect(await pressAt([makeObj("obj_a", 10)], undefined)).toBe("obj_a");
  });
});
