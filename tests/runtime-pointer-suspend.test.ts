import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { dodgeRockGame } from "../src/fixtures/dodge-rock.js";
import { LogicEvaluator, type EvaluatorContext } from "../src/runtime/engine/evaluator.js";
import { GameEngine } from "../src/runtime/engine/game-engine.js";
import { InputDispatcher } from "../src/runtime/input/input.js";
import type { InputState, RuntimeGameObject } from "../src/runtime/types.js";
import type { GameDefinition } from "../src/schemas/game.js";

type Listener = (e: unknown) => void;

function fakeTarget() {
  const listeners = new Map<string, Listener>();
  return {
    addEventListener: (type: string, fn: Listener) => void listeners.set(type, fn),
    removeEventListener: (type: string) => void listeners.delete(type),
    fire: (type: string, clientX: number, clientY: number) => listeners.get(type)?.({ clientX, clientY }),
  };
}

/** 画面の (100, 100) から 480x270 で置いたキャンバス */
function fakeCanvas() {
  return {
    ...fakeTarget(),
    width: 480,
    height: 270,
    getBoundingClientRect: () => ({ left: 100, top: 100, width: 480, height: 270 }),
  };
}

let win: ReturnType<typeof fakeTarget>;
beforeEach(() => {
  win = fakeTarget();
  vi.stubGlobal("window", win);
});
afterEach(() => vi.unstubAllGlobals());

function follow(pointerEntered: boolean | undefined): number {
  const obj = { id: "o", x: 100, y: 100, width: 32, height: 32 } as RuntimeGameObject;
  const input = { x: 300, y: 100, pointerEntered } as InputState;
  const ctx: EvaluatorContext = {
    objects: new Map([["o", obj]]),
    counters: new Map(),
    input,
    isGameStartFrame: false,
    onPlaySE: () => {},
    onGameClear: () => {},
    onGameFail: () => {},
  };
  LogicEvaluator.evaluateFrame(
    [
      {
        id: "e",
        name: "e",
        targetObjectId: null,
        trigger: { type: "TICK" },
        conditions: [],
        actions: [{ type: "MOVE", targetObjectId: "o", movement: { moveType: "HOMING", targetId: "MOUSE", speed: 8 } }],
      },
    ],
    ctx
  );
  return obj.x;
}

describe("マウス追従: ステージに入るまで追いかけない", () => {
  it("pointerEntered が false なら動かず、true と省略は動く", () => {
    expect(follow(false)).toBe(100);
    expect(follow(true)).toBeGreaterThan(100);
    expect(follow(undefined)).toBeGreaterThan(100);
  });

  it("外の pointermove では入った扱いにならず、中に入ったあとは外へ出ても追いかけ続ける", () => {
    const input = new InputDispatcher();
    const canvas = fakeCanvas();
    input.attach(canvas as unknown as HTMLCanvasElement);
    expect(input.getState().pointerEntered).toBe(false);

    for (const [x, y] of [[99, 200], [581, 200], [300, 99], [300, 371]] as const) {
      win.fire("pointermove", x, y);
      expect(input.getState().pointerEntered).toBe(false);
    }
    win.fire("pointermove", 100, 100); // 左上の角は中
    expect(input.getState().pointerEntered).toBe(true);
    win.fire("pointermove", 900, 900);
    expect(input.getState().pointerEntered).toBe(true);
  });

  it("やり直すときは、いま中にあれば true、外なら false", () => {
    const input = new InputDispatcher();
    const canvas = fakeCanvas();
    input.attach(canvas as unknown as HTMLCanvasElement);
    win.fire("pointermove", 300, 200);
    input.resetPointerEntered();
    expect(input.getState().pointerEntered).toBe(true);
    win.fire("pointermove", 900, 900);
    input.resetPointerEntered();
    expect(input.getState().pointerEntered).toBe(false);
  });
});

/** ブラウザのない環境でエンジンを1フレームずつ進める */
function startEngine(game: GameDefinition) {
  vi.stubGlobal("requestAnimationFrame", () => 1);
  vi.stubGlobal("cancelAnimationFrame", () => {});
  // スプライトの下ごしらえに使うキャンバスは、何もしない偽物にする
  const context = new Proxy({} as Record<string, unknown>, {
    get: (_, key) => (key === "createImageData" ? (w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => {}),
    set: () => true,
  });
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => context }) });
  const engine = new GameEngine();
  const canvas = { ...fakeCanvas(), getContext: () => null };
  engine.attachCanvas(canvas as unknown as HTMLCanvasElement);
  engine.loadGame(game);
  let now = 0;
  const internal = engine as unknown as { tick(n: number): void; lastTimestamp: number };
  internal.lastTimestamp = 0;
  const run = (seconds: number) => {
    for (let i = 0; i < Math.round(seconds * 20); i++) internal.tick((now += 50));
  };
  return { engine, canvas, run };
}

const quietGame = (): GameDefinition => ({ ...structuredClone(dodgeRockGame), events: [] });

describe("setSuspended (確認ダイアログ中の停止)", () => {
  it("止めている間は時間が進まず、解くと続きから進む", () => {
    const { engine, run } = startEngine(quietGame());
    run(3);
    const before = engine.getRemainingSeconds();
    engine.setSuspended(true);
    run(5);
    expect(engine.getRemainingSeconds()).toBe(before);
    engine.setSuspended(false);
    run(1);
    expect(engine.getRemainingSeconds()).toBeLessThan(before);
    engine.dispose();
  });

  it("利用者の一時停止の状態は変えない", () => {
    const { engine, run } = startEngine(quietGame());
    run(3);
    engine.setSuspended(true);
    expect(engine.isPaused()).toBe(false);
    engine.setSuspended(false);
    expect(engine.isPaused()).toBe(false);

    engine.setPaused(true);
    const before = engine.getRemainingSeconds();
    engine.setSuspended(true);
    engine.setSuspended(false);
    run(2);
    expect(engine.isPaused()).toBe(true);
    expect(engine.getRemainingSeconds()).toBe(before);
    engine.dispose();
  });

  it("止めている間に押して離した分は、再開後のクリックにならない", () => {
    const game = quietGame();
    game.events = [
      {
        id: "ev_down",
        name: "押したら負け",
        targetObjectId: null,
        trigger: { type: "MOUSE_DOWN" },
        conditions: [],
        actions: [{ type: "GAME_FAIL" }],
      },
    ];
    game.events[0]!.targetObjectId = game.objects[0]!.id;
    const player = game.objects[0]!;

    // 比べる相手: 止めていなければ、同じ操作はクリックになる
    const control = startEngine(game);
    control.run(2);
    control.canvas.fire("pointerdown", 100 + player.x, 100 + player.y);
    win.fire("pointerup", 100 + player.x, 100 + player.y);
    control.run(0.1);
    expect(control.engine.getGameState()).toBe("FAIL");
    control.engine.dispose();

    const { engine, canvas, run } = startEngine(game);
    run(2);
    engine.setSuspended(true);
    canvas.fire("pointerdown", 100 + player.x, 100 + player.y);
    win.fire("pointerup", 100 + player.x, 100 + player.y);
    engine.setSuspended(false);
    run(1);
    expect(engine.getGameState()).toBe("PLAYING");
    engine.dispose();
  });
});

describe("エンジンのやり直し", () => {
  it.each([
    ["中", 300, 200, true],
    ["外", 900, 900, false],
  ])("restart のときポインタが%sにあれば、pointerEntered をそれに合わせる", (_, x, y, expected) => {
    const { engine } = startEngine(quietGame());
    const input = (engine as unknown as { input: InputDispatcher }).input;
    win.fire("pointermove", 300, 200);
    win.fire("pointermove", x, y);
    engine.restart();
    expect(input.getState().pointerEntered).toBe(expected);
    engine.dispose();
  });
});
