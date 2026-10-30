import { describe, it, expect } from "vitest";
import { watermelonBashGame } from "../src/fixtures/watermelon-bash.js";
import { trashSortingGame } from "../src/fixtures/trash-sorting.js";
import { dodgeRockGame } from "../src/fixtures/dodge-rock.js";
import type { BgmNote } from "../src/schemas/audio.js";
import { SoundEffectSchema } from "../src/schemas/audio.js";
import { createEditorStore, createEmptyGame, validateGame } from "../src/editor/store/index.js";
import { CUSTOM_SE_PARAMS, pitchChangeLabel, randomSoundParams, SE_PRESETS } from "../src/editor/sound/se-presets.js";
import {
  defaultLowPitch,
  DRUM_PITCH,
  isSharp,
  loopSeconds,
  maxLengthFor,
  noteAt,
  noteName,
  placeNote,
  removeNoteAt,
  resizeNote,
  timeLimitStep,
  toggleDrum,
  TOTAL_STEPS,
} from "../src/editor/sound/piano-roll.js";
import { addSoundEffect, MAX_SOUND_EFFECTS, setTrackNotes } from "../src/editor/tabs/sound/soundActions.js";
import { findReferences } from "../src/editor/store/references.js";
import { issueMessage } from "../src/editor/i18n/issueMessages.js";

const note = (step: number, pitch: number, length = 1): BgmNote => ({ step, note: pitch, length, velocity: 0.8 });

describe("サウンド: 効果音のひな形", () => {
  it("ひな形6種とカスタムはスキーマ検査を通る", () => {
    expect(SE_PRESETS.map((p) => p.label)).toEqual(["ピコッ", "ジャンプ", "コイン", "ドカン", "ヒット", "ミス"]);
    for (const p of [...SE_PRESETS.map((x) => x.params), CUSTOM_SE_PARAMS]) {
      expect(SoundEffectSchema.safeParse({ id: "se_x", name: "x", ...p }).success).toBe(true);
    }
  });

  it("「おまかせ」は何回作っても範囲内で、波形を指定すればその波形になる", () => {
    let seed = 1;
    const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 200; i++) {
      const p = randomSoundParams(random);
      expect(SoundEffectSchema.safeParse({ id: "se_x", name: "x", ...p }).success).toBe(true);
    }
    expect(randomSoundParams(random, "triangle").waveType).toBe("triangle");
  });

  it("高さの変化を言葉で添える", () => {
    expect(pitchChangeLabel(300)).toBe("上がる");
    expect(pitchChangeLabel(-1)).toBe("下がる");
    expect(pitchChangeLabel(0)).toBe("変わらない");
  });

  it("効果音を追加して選ぶ。上限を超えては追加しない", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    const id = addSoundEffect(store, SE_PRESETS[0]!.params, "ピコッ")!;
    expect(store.getState().game.assets.soundEffects[0]).toMatchObject({ id, name: "ピコッ", waveType: "square" });
    expect(store.getState().selection).toEqual({ collection: "soundEffects", id });
    for (let i = 1; i < MAX_SOUND_EFFECTS; i++) addSoundEffect(store, CUSTOM_SE_PARAMS, `効果音${i}`);
    expect(addSoundEffect(store, CUSTOM_SE_PARAMS, "あふれ")).toBeNull();
    expect(store.getState().issues).toEqual([]);
  });

  it("使われている効果音は参照として見つかる（削除の確認用）", () => {
    const se = watermelonBashGame.assets.soundEffects[0]!;
    expect(findReferences(watermelonBashGame, "soundEffects", se.id).length).toBeGreaterThan(0);
  });
});

describe("サウンド: ピアノロール", () => {
  it("音名をドレミで表す（60＝ド4）", () => {
    expect(noteName(60)).toBe("ド4");
    expect(noteName(61)).toBe("ド#4");
    expect(noteName(69)).toBe("ラ4");
    expect(noteName(24)).toBe("ド1");
    expect(isSharp(61)).toBe(true);
    expect(isSharp(64)).toBe(false);
  });

  it("空いているマスに1マスの音を置き、押した音を消す", () => {
    const placed = placeNote([], 4, 60);
    expect(placed).toEqual([note(4, 60)]);
    expect(noteAt(placed, 4, 60)).toBeDefined();
    expect(removeNoteAt(placed, 4, 60)).toEqual([]);
  });

  it("1トラックで同時に1音: 前から伸びている音は手前で切り、同じステップの音は置き換える", () => {
    const long = [note(0, 60, 8)];
    expect(placeNote(long, 4, 64)).toEqual([note(0, 60, 4), note(4, 64)]);
    expect(placeNote([note(4, 60)], 4, 67)).toEqual([note(4, 67)]);
  });

  it("伸ばせるのは次の音の手前・16マス・128ステップの終わりまで", () => {
    const notes = [note(0, 60), note(5, 62)];
    expect(maxLengthFor(notes, notes[0]!)).toBe(5);
    expect(resizeNote(notes, 0, 60, 99)[0]!.length).toBe(5);
    expect(resizeNote([note(0, 60)], 0, 60, 99)[0]!.length).toBe(16);
    expect(resizeNote([note(125, 60)], 125, 60, 10)[0]!.length).toBe(3);
    expect(resizeNote([note(0, 60, 4)], 0, 60, 0)[0]!.length).toBe(1);
  });

  it("ドラムは鳴らす／鳴らさないを切り替える", () => {
    const on = toggleDrum([], 2);
    expect(on).toEqual([{ step: 2, note: DRUM_PITCH, length: 1, velocity: 0.8 }]);
    expect(toggleDrum(on, 2)).toEqual([]);
  });

  it("1周の秒数と、制限時間が終わる位置", () => {
    expect(loopSeconds(120)).toBe(16);
    expect(timeLimitStep(120, 10)).toBe(80);
    expect(timeLimitStep(240, 10)).toBeNull(); // 1周8秒なので曲が繰り返す
  });

  it("表示する最も低い音は、トラックの音がおさまるドの音", () => {
    expect(defaultLowPitch([note(0, 65), note(2, 79)], 60)).toBe(60);
    expect(defaultLowPitch([note(0, 41)], 60)).toBe(36);
    expect(defaultLowPitch([], 48)).toBe(48);
  });

  it("サンプル3種のBGMはすべて128ステップの中にあり、打ち込みで壊れない", () => {
    for (const game of [watermelonBashGame, trashSortingGame, dodgeRockGame]) {
      const store = createEditorStore(structuredClone(game));
      for (const t of ["lead", "bass", "percussion"] as const) {
        for (const n of game.assets.bgm.tracks[t]) expect(n.step + n.length).toBeLessThanOrEqual(TOTAL_STEPS + 16);
        setTrackNotes(store, t, t === "percussion" ? toggleDrum(game.assets.bgm.tracks[t], 127) : placeNote(game.assets.bgm.tracks[t], 127, 72));
      }
      expect(store.getState().issues).toEqual([]);
    }
  });

  it("音を置く1回の操作が、取り消し1回で戻る", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    setTrackNotes(store, "lead", placeNote([], 0, 60));
    store.getState().undo();
    expect(store.getState().game.assets.bgm.tracks.lead).toEqual([]);
  });
});

describe("サウンド: エラー文", () => {
  it("効果音とBGMの範囲外の値を日本語で出す", () => {
    const game = structuredClone(watermelonBashGame);
    game.assets.soundEffects[0]!.frequency = 5000;
    game.assets.bgm.bpm = 300;
    const messages = validateGame(game).map(issueMessage);
    expect(messages).toContain("高さは4000以下にしてください");
    expect(messages).toContain("テンポは240以下にしてください");
  });
});
