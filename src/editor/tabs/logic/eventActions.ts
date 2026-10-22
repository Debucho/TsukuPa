import type { Draft } from "immer";
import type { GameEvent } from "../../../schemas/event.js";
import type { EditorStore, EditOptions } from "../../store/store.js";
import { generateId } from "../../store/collections.js";
import { moveIndex } from "../../logic/defaults.js";
import type { EventTemplate } from "../../logic/templates.js";

/** イベントの上限 (スキーマと同じ) */
export const MAX_EVENTS = 64;

/** イベントを追加できない理由 (追加できるなら null) */
export function addBlockedReason(store: EditorStore): string | null {
  const { game } = store.getState();
  if (game.objects.length === 0) return "先にオブジェクトを置いてください";
  if (game.events.length >= MAX_EVENTS) return `イベントは${MAX_EVENTS}個までです`;
  return null;
}

/**
 * ひな形 (または「カスタム」) からイベントを追加して選択し、新しいIDを返す
 * target は当てはめる対象オブジェクト (絞り込み中のオブジェクトなど)
 */
export function addEvent(store: EditorStore, template: EventTemplate, target: string | null): string | null {
  if (addBlockedReason(store)) return null;
  const { game, edit } = store.getState();
  const id = generateId("events", game.events.map((e) => e.id));
  const event = template.build(id, game, target);
  edit((draft) => {
    draft.events.push(event);
  });
  store.getState().select({ collection: "events", id });
  return id;
}

/**
 * 指定したイベントだけを変更する (見つからなければ何もしない)
 */
export function editEvent(
  store: EditorStore,
  id: string,
  recipe: (event: Draft<GameEvent>) => void,
  opts?: EditOptions
): void {
  store.getState().edit((draft) => {
    const event = draft.events.find((e) => e.id === id);
    if (event) recipe(event);
  }, opts);
}

/** イベントを1つ上下に動かす (実行の順番が変わる) */
export function moveEvent(store: EditorStore, id: string, delta: -1 | 1): void {
  const { game, edit } = store.getState();
  const next = moveIndex(game.events, game.events.findIndex((e) => e.id === id), delta);
  if (next) edit((draft) => void (draft.events = next as Draft<GameEvent>[]));
}

/** 動作を1つ上下に動かす */
export function moveAction(store: EditorStore, eventId: string, index: number, delta: -1 | 1): void {
  editEvent(store, eventId, (event) => {
    const next = moveIndex(event.actions, index, delta);
    if (next) event.actions = next;
  });
}

/** 動作を消す (最後の1つは消さない。スキーマで1つ以上必要なため) */
export function removeAction(store: EditorStore, eventId: string, index: number): void {
  editEvent(store, eventId, (event) => {
    if (event.actions.length > 1) event.actions.splice(index, 1);
  });
}
