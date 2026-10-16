import type { GameDefinition } from "../../schemas/game.js";
import type { CollectionKey } from "./collections.js";

/**
 * あるアイテムを参照している箇所
 */
export interface ReferenceSite {
  /** ゲームデータ内のパス (例: ["events", 2, "actions", 0, "targetObjectId"]) */
  path: (string | number)[];
  /** 参照元の種類 */
  ownerKind: "object" | "event" | "rules";
  /** 参照元のID (rules の場合は "rules") */
  ownerId: string;
  /** 参照元の表示名 */
  ownerName: string;
}

/**
 * 指定アイテムを参照している箇所をすべて列挙する
 * 削除前の確認ダイアログ (「イベント3件で使われています」) に使う
 */
export function findReferences(
  game: GameDefinition,
  key: CollectionKey,
  id: string
): ReferenceSite[] {
  const sites: ReferenceSite[] = [];

  game.events.forEach((ev, evIdx) => {
    const add = (path: (string | number)[]) =>
      sites.push({ path: ["events", evIdx, ...path], ownerKind: "event", ownerId: ev.id, ownerName: ev.name });

    if (key === "objects") {
      if (ev.targetObjectId === id) add(["targetObjectId"]);
      if ((ev.trigger.type === "DROP" || ev.trigger.type === "COLLISION") && ev.trigger.withObjectId === id) {
        add(["trigger", "withObjectId"]);
      }
      ev.conditions.forEach((c, i) => {
        if ((c.type === "OBJECT_STATE" || c.type === "OBJECT_POSITION") && c.objectId === id) {
          add(["conditions", i, "objectId"]);
        }
      });
      ev.actions.forEach((a, i) => {
        if ("targetObjectId" in a && a.targetObjectId === id) add(["actions", i, "targetObjectId"]);
        if (a.type === "MOVE" && a.movement.moveType === "HOMING" && a.movement.targetId === id) {
          add(["actions", i, "movement", "targetId"]);
        }
      });
    } else if (key === "counters") {
      if (ev.trigger.type === "COUNTER_REACHED" && ev.trigger.counterId === id) add(["trigger", "counterId"]);
      ev.conditions.forEach((c, i) => {
        if (c.type === "COUNTER_CHECK" && c.counterId === id) add(["conditions", i, "counterId"]);
      });
      ev.actions.forEach((a, i) => {
        if (a.type === "MODIFY_COUNTER" && a.counterId === id) add(["actions", i, "counterId"]);
      });
    } else if (key === "soundEffects") {
      ev.actions.forEach((a, i) => {
        if (a.type === "PLAY_SE" && a.soundId === id) add(["actions", i, "soundId"]);
      });
    }
  });

  if (key === "sprites") {
    game.objects.forEach((obj, idx) => {
      if (obj.spriteId === id) {
        sites.push({ path: ["objects", idx, "spriteId"], ownerKind: "object", ownerId: obj.id, ownerName: obj.name });
      }
    });
  }

  const rules = game.rules;
  const addRule = (field: string) =>
    sites.push({ path: ["rules", ...field.split(".")], ownerKind: "rules", ownerId: "rules", ownerName: "勝敗ルール" });
  if (key === "counters" && rules.timeUpRule.type === "COUNTER_CHECK" && rules.timeUpRule.counterId === id) {
    addRule("timeUpRule.counterId");
  }
  if (key === "soundEffects") {
    if (rules.clearSoundId === id) addRule("clearSoundId");
    if (rules.failSoundId === id) addRule("failSoundId");
  }

  return sites;
}

/**
 * 参照箇所を確認ダイアログ用の文言にまとめる (例: "イベント3件・勝敗ルールで使われています")
 * 参照がなければ null
 */
export function describeReferences(sites: ReferenceSite[]): string | null {
  if (sites.length === 0) return null;
  const count = (kind: ReferenceSite["ownerKind"]) =>
    new Set(sites.filter((s) => s.ownerKind === kind).map((s) => s.ownerId)).size;

  const parts: string[] = [];
  const events = count("event");
  const objects = count("object");
  if (events > 0) parts.push(`イベント${events}件`);
  if (objects > 0) parts.push(`オブジェクト${objects}件`);
  if (count("rules") > 0) parts.push("勝敗ルール");
  return `${parts.join("・")}で使われています`;
}
