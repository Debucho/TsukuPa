import { describe, it, expect } from "vitest";
import { SAMPLE_GAMES, findSampleGameKey } from "../src/runtime/components/sample-games.js";
import { watermelonBashGame, trashSortingGame, dodgeRockGame } from "../src/fixtures/index.js";
import type { GameDefinition } from "../src/schemas/game.js";

const withId = (base: GameDefinition, id: string): GameDefinition => ({
  ...base,
  metadata: { ...base.metadata, id },
});

describe("サンプルゲームの見分け（metadata.id の完全一致）", () => {
  it("3つのサンプルで、それぞれ対応する名前が返る", () => {
    expect(findSampleGameKey(watermelonBashGame)).toBe("watermelon");
    expect(findSampleGameKey(trashSortingGame)).toBe("trash");
    expect(findSampleGameKey(dodgeRockGame)).toBe("dodge");
  });

  it("SAMPLE_GAMES の各名前が対応するサンプルを指す", () => {
    expect(SAMPLE_GAMES.watermelon).toBe(watermelonBashGame);
    expect(SAMPLE_GAMES.trash).toBe(trashSortingGame);
    expect(SAMPLE_GAMES.dodge).toBe(dodgeRockGame);
  });

  it("部分一致の ID では選ばれない", () => {
    for (const id of ["game_my_trash", "game_dodge_rock_2", "trash", "dodge", "watermelon", "game_dodge", ""]) {
      expect(findSampleGameKey(withId(dodgeRockGame, id)), id).toBeNull();
    }
  });

  it("大文字・小文字の違う ID では選ばれない", () => {
    expect(findSampleGameKey(withId(dodgeRockGame, "GAME_DODGE_ROCK"))).toBeNull();
    expect(findSampleGameKey(withId(trashSortingGame, trashSortingGame.metadata.id.toUpperCase()))).toBeNull();
  });

  it("サンプルをコピーして ID だけ変えたゲームは選ばれない", () => {
    for (const g of [watermelonBashGame, trashSortingGame, dodgeRockGame]) {
      expect(findSampleGameKey(withId(g, "game_my_copy"))).toBeNull();
    }
  });

  it("サンプルの ID は重複していない", () => {
    const ids = Object.values(SAMPLE_GAMES).map((g) => g.metadata.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
