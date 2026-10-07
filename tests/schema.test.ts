import { describe, it, expect } from "vitest";
import {
  MetadataSchema,
  CounterSchema,
  SpriteSchema,
  GameObjectSchema,
  GameDefinitionSchema,
  validateGameReferences,
} from "../src/schemas/index.js";
import { watermelonBashGame } from "../src/fixtures/index.js";

describe("MetadataSchema Validation", () => {
  it("should validate valid metadata", () => {
    const valid = {
      id: "game_01",
      title: "Test Title",
      author: "Test Author",
      timeLimitSeconds: 10,
      backgroundColor: "#123456",
    };
    const result = MetadataSchema.safeParse(valid);
    expect(result.success).toBe(true);
  });

  it("should fail when title exceeds 30 characters", () => {
    const invalid = {
      id: "game_01",
      title: "1234567890123456789012345678901", // 31 chars
      author: "Test Author",
    };
    const result = MetadataSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it("should fail when timeLimitSeconds is out of bounds", () => {
    expect(MetadataSchema.safeParse({ id: "1", title: "T", author: "A", timeLimitSeconds: 0 }).success).toBe(false);
    expect(MetadataSchema.safeParse({ id: "1", title: "T", author: "A", timeLimitSeconds: 16 }).success).toBe(false);
    expect(MetadataSchema.safeParse({ id: "1", title: "T", author: "A", timeLimitSeconds: 10 }).success).toBe(true);
  });

  it("should fail when backgroundColor is invalid HEX", () => {
    expect(MetadataSchema.safeParse({ id: "1", title: "T", author: "A", backgroundColor: "blue" }).success).toBe(false);
    expect(MetadataSchema.safeParse({ id: "1", title: "T", author: "A", backgroundColor: "#XYZ123" }).success).toBe(false);
    expect(MetadataSchema.safeParse({ id: "1", title: "T", author: "A", backgroundColor: "#fff" }).success).toBe(true);
    expect(MetadataSchema.safeParse({ id: "1", title: "T", author: "A", backgroundColor: "#112233" }).success).toBe(true);
  });
});

describe("CounterSchema Validation", () => {
  it("should validate valid counter", () => {
    const valid = {
      id: "cnt_hp",
      label: "HP",
      initialValue: 10,
      min: 0,
      max: 20,
    };
    expect(CounterSchema.safeParse(valid).success).toBe(true);
  });

  it("should fail when min > max", () => {
    const invalid = {
      id: "cnt_hp",
      label: "HP",
      initialValue: 10,
      min: 50,
      max: 20,
    };
    const result = CounterSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });

  it("should fail when initialValue is outside [min, max]", () => {
    const invalid = {
      id: "cnt_hp",
      label: "HP",
      initialValue: 100,
      min: 0,
      max: 50,
    };
    const result = CounterSchema.safeParse(invalid);
    expect(result.success).toBe(false);
  });
});

describe("SpriteSchema Validation", () => {
  it("should reject frame data with incorrect length", () => {
    const invalidFrame = "0".repeat(500); // 500 characters instead of 1024
    const result = SpriteSchema.safeParse({
      id: "spr_test",
      name: "Test",
      palette: ["#000000"],
      frames: [invalidFrame],
    });
    expect(result.success).toBe(false);
  });

  it("should accept valid 1024-char hex frame data", () => {
    const validFrame = "a".repeat(1024);
    const result = SpriteSchema.safeParse({
      id: "spr_test",
      name: "Test",
      palette: ["#000000"],
      frames: [validFrame],
    });
    expect(result.success).toBe(true);
  });

  it("should accept valid 1024-number array frame data", () => {
    const validFrame = Array.from({ length: 1024 }, () => 0);
    const result = SpriteSchema.safeParse({
      id: "spr_test",
      name: "Test",
      palette: ["#000000"],
      frames: [validFrame],
    });
    expect(result.success).toBe(true);
  });
});

describe("GameObjectSchema Validation", () => {
  it("should reject coordinate out of bounds", () => {
    expect(GameObjectSchema.safeParse({
      id: "obj_1",
      spriteId: "spr_1",
      x: -1,
      y: 100,
    }).success).toBe(false);

    expect(GameObjectSchema.safeParse({
      id: "obj_1",
      spriteId: "spr_1",
      x: 500, // max 480
      y: 100,
    }).success).toBe(false);
  });
});

describe("Referential Integrity Validation", () => {
  it("should catch non-existent sprite ID in objects", () => {
    const invalidGame = structuredClone(watermelonBashGame);
    invalidGame.objects[0]!.spriteId = "spr_unknown";

    const { valid, errors } = validateGameReferences(invalidGame);
    expect(valid).toBe(false);
    expect(errors.some((e) => e.includes("Referenced sprite ID 'spr_unknown' does not exist"))).toBe(true);

    const schemaResult = GameDefinitionSchema.safeParse(invalidGame);
    expect(schemaResult.success).toBe(false);
  });

  it("should catch non-existent object ID in events", () => {
    const invalidGame = structuredClone(watermelonBashGame);
    invalidGame.events[0]!.targetObjectId = "obj_ghost";

    const { valid, errors } = validateGameReferences(invalidGame);
    expect(valid).toBe(false);
    expect(errors.some((e) => e.includes("Referenced target object ID 'obj_ghost' does not exist"))).toBe(true);
  });

  it("should catch non-existent counter ID in actions", () => {
    const invalidGame = structuredClone(watermelonBashGame);
    const counterAction = invalidGame.events.find((e) => e.id === "ev_click_suika")!.actions.find((a) => a.type === "MODIFY_COUNTER");
    if (counterAction && counterAction.type === "MODIFY_COUNTER") {
      counterAction.counterId = "cnt_missing";
    }

    const { valid, errors } = validateGameReferences(invalidGame);
    expect(valid).toBe(false);
    expect(errors.some((e) => e.includes("references non-existent counter ID 'cnt_missing'"))).toBe(true);
  });

  it("should catch non-existent sound ID in actions", () => {
    const invalidGame = structuredClone(watermelonBashGame);
    const seAction = invalidGame.events.find((e) => e.id === "ev_click_suika")!.actions.find((a) => a.type === "PLAY_SE");
    if (seAction && seAction.type === "PLAY_SE") {
      seAction.soundId = "se_missing";
    }

    const { valid, errors } = validateGameReferences(invalidGame);
    expect(valid).toBe(false);
    expect(errors.some((e) => e.includes("references non-existent sound ID 'se_missing'"))).toBe(true);
  });

  it("should detect duplicate IDs in objects", () => {
    const invalidGame = structuredClone(watermelonBashGame);
    invalidGame.objects.push({ ...invalidGame.objects[0]! });

    const { valid, errors } = validateGameReferences(invalidGame);
    expect(valid).toBe(false);
    expect(errors.some((e) => e.includes("Duplicate object ID"))).toBe(true);
  });
});
