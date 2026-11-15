import { describe, it, expect } from "vitest";
import React from "react";
import { renderToString } from "react-dom/server";
import { EditorStoreContext } from "../src/editor/store/hooks.js";
import { BgmTab } from "../src/editor/tabs/sound/BgmTab.js";
import { watermelonBashGame } from "../src/fixtures/watermelon-bash.js";
import { trashSortingGame } from "../src/fixtures/trash-sorting.js";
import { dodgeRockGame } from "../src/fixtures/dodge-rock.js";
import type { BgmNote } from "../src/schemas/audio.js";
import { BgmSchema, SoundEffectSchema } from "../src/schemas/audio.js";
import { drumKind } from "../src/runtime/audio/synth.js";
import { createEditorStore, createEmptyGame, validateGame } from "../src/editor/store/index.js";
import { CUSTOM_SE_PARAMS, pitchChangeLabel, randomSoundParams, SE_PRESETS } from "../src/editor/sound/se-presets.js";
import {
  defaultLowPitch,
  drumAt,
  DRUM_ROWS,
  hasLegacyDrums,
  INSTRUMENT_LABELS,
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
  trackKeys,
  trackLabel,
  trackNotes,
  trackVoice,
} from "../src/editor/sound/piano-roll.js";
import { addExtraTrack, addSoundEffect, MAX_SOUND_EFFECTS, removeExtraTrack, setTrackNotes } from "../src/editor/tabs/sound/soundActions.js";
import { findReferences } from "../src/editor/store/references.js";
import { issueMessage } from "../src/editor/i18n/issueMessages.js";
import { tabForPath } from "../src/editor/issueLocation.js";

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

  it("ドラムの種類は note の値で決まる（36キック・38スネア・42ハイハット、ほかはこれまでのノイズ）", () => {
    expect(drumKind(36)).toBe("kick");
    expect(drumKind(38)).toBe("snare");
    expect(drumKind(42)).toBe("hihat");
    expect(drumKind(1)).toBe("noise");
    expect(DRUM_ROWS.map((r) => r.label)).toEqual(["ハイハット", "スネア", "キック"]);
  });

  it("ドラムは段ごとに鳴らす／鳴らさないを切り替え、種類の違う音は重ねられる", () => {
    const kick = toggleDrum([], 2, 36);
    expect(kick).toEqual([{ step: 2, note: 36, length: 1, velocity: 0.8 }]);
    const both = toggleDrum(kick, 2, 42);
    expect(both).toHaveLength(2);
    expect(drumAt(both, 2, 36)).toBe(true);
    expect(drumAt(both, 2, 38)).toBe(false);
    expect(toggleDrum(both, 2, 36)).toEqual([{ step: 2, note: 42, length: 1, velocity: 0.8 }]);
  });

  it("これまでの値のドラムは「ノイズ」の段で扱う", () => {
    const legacy = [{ step: 0, note: 1, length: 1, velocity: 0.5 }];
    expect(hasLegacyDrums(legacy)).toBe(true);
    expect(hasLegacyDrums(toggleDrum([], 0, 36))).toBe(false);
    expect(drumAt(legacy, 0, 1, true)).toBe(true);
    expect(toggleDrum(legacy, 0, 1, true)).toEqual([]);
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
        setTrackNotes(store, t, t === "percussion" ? toggleDrum(game.assets.bgm.tracks[t], 127, 38) : placeNote(game.assets.bgm.tracks[t], 127, 72));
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

describe("サウンド: トラックの追加", () => {
  it("最初はメロディ・ベース・ドラムの3つ", () => {
    const bgm = createEmptyGame("game_test").assets.bgm;
    expect(trackKeys(bgm)).toEqual(["lead", "bass", "percussion"]);
    expect(trackKeys(bgm).map(trackLabel)).toEqual(["メロディ", "ベース", "ドラム"]);
    expect(trackKeys(bgm).map((k) => trackVoice(bgm, k))).toEqual(["square", "triangle", "drum"]);
  });

  it("追加は2つ（全部で5つ）まで。最後の1つを消すと extra ごとなくなる", () => {
    const store = createEditorStore(createEmptyGame("game_test"));
    expect(addExtraTrack(store, "sawtooth")).toBe("extra0");
    expect(addExtraTrack(store, "drum")).toBe("extra1");
    expect(addExtraTrack(store, "square")).toBeNull();
    let bgm = store.getState().game.assets.bgm;
    expect(trackKeys(bgm).map(trackLabel)).toEqual(["メロディ", "ベース", "ドラム", "トラック4", "トラック5"]);
    expect(trackVoice(bgm, "extra1")).toBe("drum");
    // 音色は波形の名前ではなく、聞こえ方の擬音で呼ぶ
    expect(["square", "triangle", "sawtooth", "drum"].map((v) => INSTRUMENT_LABELS[v as "square"])).toEqual(["ピコピコ", "ポワーン", "ビーッ", "ドンタン"]);

    setTrackNotes(store, "extra0", placeNote([], 0, 72));
    expect(trackNotes(store.getState().game.assets.bgm, "extra0")).toEqual([note(0, 72)]);
    expect(store.getState().issues).toEqual([]);

    removeExtraTrack(store, 0);
    bgm = store.getState().game.assets.bgm;
    expect(bgm.tracks.extra).toEqual([{ instrument: "drum", notes: [] }]);
    removeExtraTrack(store, 0);
    expect("extra" in store.getState().game.assets.bgm.tracks).toBe(false);
    store.getState().undo();
    expect(store.getState().game.assets.bgm.tracks.extra).toHaveLength(1);
  });

  it("スキーマ: extra は省略でき、3つ以上は受け付けない", () => {
    const base = createEmptyGame("game_test").assets.bgm;
    expect(BgmSchema.safeParse(base).success).toBe(true);
    const track = { instrument: "square", notes: [] };
    expect(BgmSchema.safeParse({ ...base, tracks: { ...base.tracks, extra: [track, track] } }).success).toBe(true);
    expect(BgmSchema.safeParse({ ...base, tracks: { ...base.tracks, extra: [track, track, track] } }).success).toBe(false);
    expect(BgmSchema.safeParse({ ...base, tracks: { ...base.tracks, extra: [{ instrument: "piano", notes: [] }] } }).success).toBe(false);
  });

  it("サンプル3種のドラムはキック・スネア・ハイハットで打ち込まれている", () => {
    for (const game of [watermelonBashGame, trashSortingGame, dodgeRockGame]) {
      const kinds = new Set(game.assets.bgm.tracks.percussion.map((n) => drumKind(n.note)));
      expect([...kinds].sort()).toEqual(["hihat", "kick", "snare"]);
    }
  });
});

describe("サウンド: タブ", () => {
  it("効果音のエラーは「効果音」タブ、BGMのエラーは「BGM」タブに案内する", () => {
    expect(tabForPath(["assets", "soundEffects", 0, "frequency"])).toBe("sound");
    expect(tabForPath(["assets", "bgm", "bpm"])).toBe("bgm");
    expect(tabForPath(["assets", "bgm", "tracks", "extra"])).toBe("bgm");
  });
});

describe("サウンド: BGMの題名（確認メモ#002）", () => {
  it("題名は空でもエラーにならず、欄に「（題名なし）」と薄く出す", () => {
    const game = createEmptyGame("game_test");
    game.assets.bgm.title = "";
    const store = createEditorStore(game);
    expect(store.getState().issues).toEqual([]);
    // サーバー描画では zustand が「最初の状態」を読むので、いまの状態を読ませる
    store.getInitialState = store.getState;
    const html = renderToString(React.createElement(EditorStoreContext.Provider, { value: store }, React.createElement(BgmTab)));
    expect(html).toContain('placeholder="（題名なし）"');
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
    const track = { instrument: "square" as const, notes: [] };
    game.assets.bgm.tracks.extra = [track, track, track];
    expect(validateGame(game).map(issueMessage)).toContain("追加のトラックは2個までです");
  });
});
