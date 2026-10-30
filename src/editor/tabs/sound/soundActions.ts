import type { Draft } from "immer";
import type { BgmInstrument, BgmNote } from "../../../schemas/audio.js";
import type { EditorStore, EditOptions } from "../../store/store.js";
import { createDefaultItem, generateId } from "../../store/collections.js";
import type { SoundParams } from "../../sound/se-presets.js";
import { extraIndex, MAX_EXTRA_TRACKS, type TrackKey } from "../../sound/piano-roll.js";

/** 効果音の上限 (スキーマと同じ) */
export const MAX_SOUND_EFFECTS = 16;

/** 効果音を追加して選び、IDを返す (上限なら null) */
export function addSoundEffect(store: EditorStore, params: SoundParams, name: string): string | null {
  const { game, edit } = store.getState();
  if (game.assets.soundEffects.length >= MAX_SOUND_EFFECTS) return null;
  const id = generateId("soundEffects", game.assets.soundEffects.map((s) => s.id));
  const se = { ...createDefaultItem("soundEffects", id, game), ...params, name: name.slice(0, 30) };
  edit((draft) => void draft.assets.soundEffects.push(se));
  store.getState().select({ collection: "soundEffects", id });
  return id;
}

/** BGMのトラックの音を置き換える */
export function setTrackNotes(store: EditorStore, track: TrackKey, notes: BgmNote[], opts?: EditOptions): void {
  const i = extraIndex(track);
  store.getState().edit((draft) => {
    const tracks = draft.assets.bgm.tracks;
    if (i === null) tracks[track as "lead" | "bass" | "percussion"] = notes as Draft<BgmNote>[];
    else if (tracks.extra?.[i]) tracks.extra[i]!.notes = notes as Draft<BgmNote>[];
  }, opts);
}

/** 追加トラックを足し、そのトラックを返す (上限なら null) */
export function addExtraTrack(store: EditorStore, instrument: BgmInstrument): TrackKey | null {
  const extra = store.getState().game.assets.bgm.tracks.extra ?? [];
  if (extra.length >= MAX_EXTRA_TRACKS) return null;
  store.getState().edit((draft) => {
    const tracks = draft.assets.bgm.tracks;
    tracks.extra = [...(tracks.extra ?? []), { instrument, notes: [] }];
  });
  return `extra${extra.length}` as TrackKey;
}

/** 追加トラックを消す (最後の1つを消したら extra ごとなくす) */
export function removeExtraTrack(store: EditorStore, index: number): void {
  store.getState().edit((draft) => {
    const tracks = draft.assets.bgm.tracks;
    if (!tracks.extra) return;
    tracks.extra.splice(index, 1);
    if (tracks.extra.length === 0) delete tracks.extra;
  });
}
