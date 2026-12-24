import { describe, it, expect, vi } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { App } from "../src/App.js";
import { watermelonBashGame } from "../src/fixtures/watermelon-bash.js";
import { DEFAULT_CLEAR_MESSAGE, DEFAULT_FAIL_MESSAGE } from "../src/runtime/engine/game-engine.js";
import * as describeText from "../src/editor/logic/describe.js";
import type { EngineCallbacks } from "../src/runtime/types.js";
import type { GameDefinition } from "../src/schemas/game.js";

// DOM のない環境なので、App の effect と state の更新を記録して、エンジンからの通知を手で呼ぶ
const spy = vi.hoisted(() => ({
  effects: [] as (() => unknown)[],
  updates: [] as unknown[],
  callbacks: {} as Record<string, unknown>,
}));

vi.mock("react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("react")>();
  const useState = (initial: unknown) => {
    const [value] = actual.useState(initial);
    return [value, (next: unknown) => spy.updates.push(next)];
  };
  const useEffect = (effect: () => unknown) => {
    spy.effects.push(effect);
  };
  return { ...actual, default: { ...actual, useState, useEffect }, useState, useEffect };
});

vi.mock("../src/runtime/engine/game-engine.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../src/runtime/engine/game-engine.js")>();
  class FakeEngine {
    setCallbacks(callbacks: Record<string, unknown>) {
      spy.callbacks = callbacks;
    }
    loadGame() {}
    getCounters() {
      return {};
    }
    dispose() {}
  }
  return { ...actual, GameEngine: FakeEngine };
});

/** エンジンから結果が通知されたときに、画面の下に出る文 */
function resultText(status: "CLEAR" | "FAIL", message?: string): unknown {
  spy.effects.length = 0;
  renderToString(React.createElement(App, {}));
  // エンジンの準備をする effect (App のもの) だけを動かす
  spy.effects[0]!();
  spy.updates.length = 0;
  (spy.callbacks as EngineCallbacks).onGameEnd!(status, message);
  return spy.updates.at(-1);
}

/** 本物のエンジンが、結果の通知で渡してくる文 (開始と同時に決着するゲームで確かめる) */
async function engineMessage(type: "GAME_CLEAR" | "GAME_FAIL", message?: string) {
  const { GameEngine } = await vi.importActual<typeof import("../src/runtime/engine/game-engine.js")>(
    "../src/runtime/engine/game-engine.js"
  );
  vi.stubGlobal("document", { createElement: () => ({ getContext: () => ({}) }) });
  try {
    const game: GameDefinition = {
      ...watermelonBashGame,
      assets: { ...watermelonBashGame.assets, bgm: undefined, soundEffects: [], sprites: [] },
      rules: { ...watermelonBashGame.rules, clearSoundId: undefined, failSoundId: undefined },
      events: [{ id: "ev_end", trigger: { type: "GAME_START" }, conditions: [], actions: [{ type, message }] }],
    } as unknown as GameDefinition;
    const ended: unknown[] = [];
    const engine = new GameEngine();
    engine.setCallbacks({ onGameEnd: (status, text) => ended.push([status, text]) });
    engine.loadGame(game);
    const step = (engine as unknown as { updateStep(dt: number): void }).updateStep.bind(engine);
    step(1); // じゅんび → プレイ中
    step(1 / 60);
    return ended;
  } finally {
    vi.unstubAllGlobals();
  }
}

describe("画面の下の結果の文は、同じ言葉を重ねない", () => {
  it("文が無いときは「クリア」「ミス」", () => {
    expect(resultText("CLEAR")).toBe("クリア");
    expect(resultText("FAIL", "")).toBe("ミス");
  });

  it("エンジンの既定の文と同じときは、その文だけ", () => {
    expect(resultText("CLEAR", DEFAULT_CLEAR_MESSAGE)).toBe("クリア！");
    expect(resultText("FAIL", DEFAULT_FAIL_MESSAGE)).toBe("しっぱい！");
  });

  it("ほかの文は「クリア：…」「ミス：…」", () => {
    expect(resultText("CLEAR", "やったね")).toBe("クリア：やったね");
    expect(resultText("FAIL", "いわに あたった！")).toBe("ミス：いわに あたった！");
    // 反対側の既定の文は、ゲームで指定した文として扱う
    expect(resultText("CLEAR", DEFAULT_FAIL_MESSAGE)).toBe("クリア：しっぱい！");
  });

  it("結果メッセージが空のゲームでは、エンジンが既定の文を渡してくる", async () => {
    expect(await engineMessage("GAME_CLEAR")).toEqual([["CLEAR", DEFAULT_CLEAR_MESSAGE]]);
    expect(await engineMessage("GAME_FAIL", "")).toEqual([["FAIL", DEFAULT_FAIL_MESSAGE]]);
  });

  it("エディタが案内する既定の文と、エンジンの既定の文が同じ", () => {
    expect(describeText.DEFAULT_CLEAR_MESSAGE).toBe(DEFAULT_CLEAR_MESSAGE);
    expect(describeText.DEFAULT_FAIL_MESSAGE).toBe(DEFAULT_FAIL_MESSAGE);
  });
});
