import { z } from "zod";
import { MetadataSchema } from "./metadata.js";
import { SpriteSchema } from "./sprite.js";
import { SoundEffectSchema, BgmSchema } from "./audio.js";
import { CounterSchema } from "./counter.js";
import { GameObjectSchema } from "./object.js";
import { GameEventSchema } from "./event.js";
import { GameRulesSchema } from "./rules.js";
import { EditorMetadataSchema } from "./editor.js";

/**
 * ゲーム内アセットコレクションスキーマ
 */
export const AssetsSchema = z.object({
  /** スプライトリスト (最大32個) */
  sprites: z.array(SpriteSchema).max(32, "Maximum 32 sprites allowed").default([]),
  /** 効果音リスト (最大16個) */
  soundEffects: z.array(SoundEffectSchema).max(16, "Maximum 16 sound effects allowed").default([]),
  /** BGM設定 */
  bgm: BgmSchema.default({
    title: "Theme",
    bpm: 120,
    measures: 8,
    tracks: { lead: [], bass: [], percussion: [] },
  }),
});

export type Assets = z.infer<typeof AssetsSchema>;

/**
 * コアゲーム定義スキーマ（ベース定義）
 */
export const BaseGameDefinitionSchema = z.object({
  /** メタデータ */
  metadata: MetadataSchema,
  /** アセット定義 */
  assets: AssetsSchema,
  /** カウンタ定義 (最大16個) */
  counters: z.array(CounterSchema).max(16, "Maximum 16 counters allowed").default([]),
  /** ゲームオブジェクト定義 (最大32個) */
  objects: z.array(GameObjectSchema).max(32, "Maximum 32 objects allowed").default([]),
  /** イベントロジック定義 (最大64個) */
  events: z.array(GameEventSchema).max(64, "Maximum 64 events allowed").default([]),
  /** 勝敗・終了判定ルール */
  rules: GameRulesSchema,
  /** エディタUI用オプショナルメタデータ (ノードUI座標等) */
  editor: EditorMetadataSchema.optional(),
});

export type BaseGameDefinition = z.infer<typeof BaseGameDefinitionSchema>;

/**
 * 参照切れエラーに付ける、機械が読める情報 (エディタのエラー文の日本語化に使う)
 */
export interface MissingRefParams {
  kind: "missingRef";
  refType: "sprite" | "soundEffect" | "counter" | "object";
  id: string;
}

/**
 * 参照整合性およびビジネスルールのカスタム検証ロジック
 */
export function validateGameReferences(
  game: BaseGameDefinition,
  ctx?: z.RefinementCtx
): { valid: boolean; errors: string[] } {
  const errors: string[] = [];

  const addError = (path: (string | number)[], message: string, params?: MissingRefParams) => {
    errors.push(`${path.join(".")}: ${message}`);
    if (ctx) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path,
        message,
        ...(params ? { params } : {}),
      });
    }
  };
  const missing = (refType: MissingRefParams["refType"], id: string): MissingRefParams => ({
    kind: "missingRef",
    refType,
    id,
  });

  // 1. ID重複チェック
  const spriteIds = new Set<string>();
  game.assets.sprites.forEach((s, idx) => {
    if (spriteIds.has(s.id)) {
      addError(["assets", "sprites", idx, "id"], `Duplicate sprite ID: '${s.id}'`);
    }
    spriteIds.add(s.id);
  });

  const seIds = new Set<string>();
  game.assets.soundEffects.forEach((se, idx) => {
    if (seIds.has(se.id)) {
      addError(["assets", "soundEffects", idx, "id"], `Duplicate sound effect ID: '${se.id}'`);
    }
    seIds.add(se.id);
  });

  const counterIds = new Set<string>();
  game.counters.forEach((c, idx) => {
    if (counterIds.has(c.id)) {
      addError(["counters", idx, "id"], `Duplicate counter ID: '${c.id}'`);
    }
    counterIds.add(c.id);
  });

  const objectIds = new Set<string>();
  game.objects.forEach((obj, idx) => {
    if (objectIds.has(obj.id)) {
      addError(["objects", idx, "id"], `Duplicate object ID: '${obj.id}'`);
    }
    objectIds.add(obj.id);
  });

  const eventIds = new Set<string>();
  game.events.forEach((ev, idx) => {
    if (eventIds.has(ev.id)) {
      addError(["events", idx, "id"], `Duplicate event ID: '${ev.id}'`);
    }
    eventIds.add(ev.id);
  });

  // 2. オブジェクトの参照整合性 (spriteId)
  game.objects.forEach((obj, idx) => {
    if (!spriteIds.has(obj.spriteId)) {
      addError(
        ["objects", idx, "spriteId"],
        `Referenced sprite ID '${obj.spriteId}' does not exist in assets.sprites`,
        missing("sprite", obj.spriteId)
      );
    }
  });

  // 3. イベントの参照整合性
  game.events.forEach((ev, evIdx) => {
    // targetObjectId の検証
    if (ev.targetObjectId !== null && !objectIds.has(ev.targetObjectId)) {
      addError(
        ["events", evIdx, "targetObjectId"],
        `Referenced target object ID '${ev.targetObjectId}' does not exist in objects`,
        missing("object", ev.targetObjectId)
      );
    }

    // トリガー内の参照
    if (ev.trigger.type === "DROP" || ev.trigger.type === "COLLISION") {
      if (!objectIds.has(ev.trigger.withObjectId)) {
        addError(
          ["events", evIdx, "trigger", "withObjectId"],
          `Trigger '${ev.trigger.type}' references non-existent object ID '${ev.trigger.withObjectId}'`,
          missing("object", ev.trigger.withObjectId)
        );
      }
    } else if (ev.trigger.type === "COUNTER_REACHED") {
      if (!counterIds.has(ev.trigger.counterId)) {
        addError(
          ["events", evIdx, "trigger", "counterId"],
          `Trigger 'COUNTER_REACHED' references non-existent counter ID '${ev.trigger.counterId}'`,
          missing("counter", ev.trigger.counterId)
        );
      }
    }

    // 条件内の参照
    ev.conditions.forEach((cond, condIdx) => {
      if (cond.type === "COUNTER_CHECK") {
        if (!counterIds.has(cond.counterId)) {
          addError(
            ["events", evIdx, "conditions", condIdx, "counterId"],
            `Condition 'COUNTER_CHECK' references non-existent counter ID '${cond.counterId}'`,
            missing("counter", cond.counterId)
          );
        }
      } else if (cond.type === "OBJECT_STATE" || cond.type === "OBJECT_POSITION") {
        if (!objectIds.has(cond.objectId)) {
          addError(
            ["events", evIdx, "conditions", condIdx, "objectId"],
            `Condition '${cond.type}' references non-existent object ID '${cond.objectId}'`,
            missing("object", cond.objectId)
          );
        }
      }
    });

    // アクション内の参照
    ev.actions.forEach((act, actIdx) => {
      if (act.type === "MOVE") {
        if (!objectIds.has(act.targetObjectId)) {
          addError(
            ["events", evIdx, "actions", actIdx, "targetObjectId"],
            `Action 'MOVE' references non-existent object ID '${act.targetObjectId}'`,
            missing("object", act.targetObjectId)
          );
        }
        if (act.movement.moveType === "HOMING") {
          if (act.movement.targetId !== "MOUSE" && !objectIds.has(act.movement.targetId)) {
            addError(
              ["events", evIdx, "actions", actIdx, "movement", "targetId"],
              `Homing move references non-existent target ID '${act.movement.targetId}'`,
              missing("object", act.movement.targetId)
            );
          }
        }
      } else if (
        act.type === "SET_VISIBILITY" ||
        act.type === "CHANGE_ANIMATION" ||
        act.type === "CHANGE_SCALE"
      ) {
        if (!objectIds.has(act.targetObjectId)) {
          addError(
            ["events", evIdx, "actions", actIdx, "targetObjectId"],
            `Action '${act.type}' references non-existent object ID '${act.targetObjectId}'`,
            missing("object", act.targetObjectId)
          );
        }
      } else if (act.type === "PLAY_SE") {
        if (!seIds.has(act.soundId)) {
          addError(
            ["events", evIdx, "actions", actIdx, "soundId"],
            `Action 'PLAY_SE' references non-existent sound ID '${act.soundId}'`,
            missing("soundEffect", act.soundId)
          );
        }
      } else if (act.type === "MODIFY_COUNTER") {
        if (!counterIds.has(act.counterId)) {
          addError(
            ["events", evIdx, "actions", actIdx, "counterId"],
            `Action 'MODIFY_COUNTER' references non-existent counter ID '${act.counterId}'`,
            missing("counter", act.counterId)
          );
        }
      }
    });
  });

  // 4. ルール内の参照整合性
  if (game.rules.timeUpRule.type === "COUNTER_CHECK") {
    if (!counterIds.has(game.rules.timeUpRule.counterId)) {
      addError(
        ["rules", "timeUpRule", "counterId"],
        `Rule 'COUNTER_CHECK' references non-existent counter ID '${game.rules.timeUpRule.counterId}'`,
        missing("counter", game.rules.timeUpRule.counterId)
      );
    }
  }
  if (game.rules.clearSoundId && !seIds.has(game.rules.clearSoundId)) {
    addError(
      ["rules", "clearSoundId"],
      `Clear sound references non-existent sound ID '${game.rules.clearSoundId}'`,
      missing("soundEffect", game.rules.clearSoundId)
    );
  }
  if (game.rules.failSoundId && !seIds.has(game.rules.failSoundId)) {
    addError(
      ["rules", "failSoundId"],
      `Fail sound references non-existent sound ID '${game.rules.failSoundId}'`,
      missing("soundEffect", game.rules.failSoundId)
    );
  }

  return {
    valid: errors.length === 0,
    errors,
  };
}

/**
 * 厳格な参照整合性チェックを含む、完成版ゲーム定義スキーマ
 */
export const GameDefinitionSchema = BaseGameDefinitionSchema.superRefine((game, ctx) => {
  validateGameReferences(game, ctx);
});

export type GameDefinition = z.infer<typeof GameDefinitionSchema>;
