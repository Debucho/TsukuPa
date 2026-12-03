import { describe, it, expect } from "vitest";
import { watermelonBashGame } from "../src/fixtures/watermelon-bash.js";
import { trashSortingGame } from "../src/fixtures/trash-sorting.js";
import { dodgeRockGame } from "../src/fixtures/dodge-rock.js";
import { GameDefinitionSchema } from "../src/schemas/game.js";
import {
  buildShareHash,
  compressGameToUrlSafe,
  decodeShareHash,
  DISCORD_MESSAGE_LIMIT,
  encodeShareHash,
  expandKeys,
  SHARE_KEY_TABLE,
  shortenKeys,
} from "../src/serializer/index.js";
import { gameKey } from "../src/sharing/blocklist.js";

const SAMPLES = [watermelonBashGame, trashSortingGame, dodgeRockGame];
/** 公開先 (docs/compliance.md 第1章) */
const PUBLIC_URL = "https://debucho.github.io/TsukuPa/";

/** スキーマに出てくる項目名をすべて集める (Zod の種類名で辿る) */
function schemaKeys(): Set<string> {
  const keys = new Set<string>();
  const seen = new Set<unknown>();
  const walk = (s: any): void => {
    if (!s || seen.has(s)) return;
    seen.add(s);
    const d = s._def;
    switch (d?.typeName) {
      case "ZodObject":
        for (const [k, v] of Object.entries(d.shape())) {
          keys.add(k);
          walk(v);
        }
        return;
      case "ZodArray":
        return walk(d.type);
      case "ZodOptional":
      case "ZodNullable":
      case "ZodDefault":
        return walk(d.innerType);
      case "ZodEffects":
        return walk(d.schema);
      case "ZodDiscriminatedUnion":
      case "ZodUnion":
        return (d.options instanceof Map ? [...d.options.values()] : d.options).forEach(walk);
      case "ZodRecord":
        return walk(d.valueType);
      case "ZodLazy":
        return walk(d.getter());
    }
  };
  walk(GameDefinitionSchema);
  return keys;
}

describe("共有URLの新しい形式 (#g=)", () => {
  it("サンプル3種を、そのまま読み戻せる", async () => {
    for (const game of SAMPLES) {
      const hash = await encodeShareHash(game);
      expect(hash.startsWith("#g=")).toBe(true);
      expect(await decodeShareHash(hash)).toEqual(GameDefinitionSchema.parse(game));
    }
  });

  it("サンプル3種の共有URLは、Discord の上限（2,000文字）に収まる", async () => {
    for (const game of SAMPLES) {
      const length = PUBLIC_URL.length + (await encodeShareHash(game)).length;
      expect(length, game.metadata.title).toBeLessThan(DISCORD_MESSAGE_LIMIT);
      // これまでの形式より短い
      expect(length).toBeLessThan(PUBLIC_URL.length + buildShareHash(game).length);
    }
  });

  it("これまでの共有URL（#game= と、ハッシュに圧縮データだけの古い形）もそのまま読める", async () => {
    for (const game of SAMPLES) {
      const expected = GameDefinitionSchema.parse(game);
      expect(await decodeShareHash(buildShareHash(game))).toEqual(expected);
      expect(await decodeShareHash(`#${compressGameToUrlSafe(game)}`)).toEqual(expected);
    }
    expect(await decodeShareHash("")).toBeNull();
    expect(await decodeShareHash("#")).toBeNull();
  });

  it("壊れたデータは例外になる（エディタで「読み取れなかった」と案内する）", async () => {
    await expect(decodeShareHash("#g=AAAA")).rejects.toThrow();
  });

  it("表示しないリストのキーは、URL の形式が変わっても同じ", async () => {
    for (const game of SAMPLES) {
      const fromNew = (await decodeShareHash(await encodeShareHash(game)))!;
      const fromOld = (await decodeShareHash(buildShareHash(game)))!;
      expect(await gameKey(fromNew)).toBe(await gameKey(fromOld));
    }
  });
});

describe("項目名の対応表", () => {
  it("スキーマのすべての項目名が表にある（項目を足したら、表の末尾に足す）", () => {
    const missing = [...schemaKeys()].filter((k) => !SHARE_KEY_TABLE.includes(k));
    expect(missing).toEqual([]);
  });

  it("表に同じ名前は2回出てこない", () => {
    expect(new Set(SHARE_KEY_TABLE).size).toBe(SHARE_KEY_TABLE.length);
  });

  it("表にない項目名や、短い名前と同じ形の項目名も、元に戻せる", () => {
    const value = { unknownKey: 1, a: { "~x": [{ x: 2, "0": 3 }] }, id: "game_x" };
    expect(expandKeys(shortenKeys(value))).toEqual(value);
  });

  it("知らない短い名前は例外になる", () => {
    expect(() => expandKeys({ zz: 1 })).toThrow();
  });
});
