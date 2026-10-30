import type { Draft } from "immer";
import type { BgmNote } from "../../../schemas/audio.js";
import type { EditorStore, EditOptions } from "../../store/store.js";
import { createDefaultItem, generateId } from "../../store/collections.js";
import type { SoundParams } from "../../sound/se-presets.js";
import type { TrackKey } from "../../sound/piano-roll.js";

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
  store.getState().edit((draft) => {
    draft.assets.bgm.tracks[track] = notes as Draft<BgmNote>[];
  }, opts);
}
