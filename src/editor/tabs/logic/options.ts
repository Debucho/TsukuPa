import type { GameDefinition } from "../../../schemas/game.js";
import { withMissing } from "../../fields/Fields.js";

type Option = { value: string; label: string };

/** オブジェクトの選択肢 (選択中の値が見つからなければ、それも残す) */
export function objectOptions(game: GameDefinition, current: string | null, extra: Option[] = []): Option[] {
  return withMissing([...extra, ...game.objects.map((o) => ({ value: o.id, label: o.name }))], current ?? "");
}

export function counterOptions(game: GameDefinition, current: string): Option[] {
  return withMissing(game.counters.map((c) => ({ value: c.id, label: c.label })), current);
}

export function soundOptions(game: GameDefinition, current: string): Option[] {
  return withMissing(game.assets.soundEffects.map((s) => ({ value: s.id, label: s.name })), current);
}
