import { describe, it, expect } from "vitest";
import { GameDefinitionSchema, validateGameReferences } from "../src/schemas/index.js";
import { watermelonBashGame, trashSortingGame, dodgeRockGame } from "../src/fixtures/index.js";

describe("Sample Game Fixtures Validation", () => {
  it("should fully validate Watermelon Bash game", () => {
    const parseResult = GameDefinitionSchema.safeParse(watermelonBashGame);
    expect(parseResult.success).toBe(true);

    const refValidation = validateGameReferences(watermelonBashGame);
    expect(refValidation.valid).toBe(true);
    expect(refValidation.errors).toEqual([]);

    expect(watermelonBashGame.rules.instruction).toBe("10かい たたけ！");
    expect(watermelonBashGame.rules.timeUpRule.type).toBe("TIMEOUT_FAIL");
    expect(watermelonBashGame.counters[0]?.id).toBe("cnt_clicks");
    expect(watermelonBashGame.editor?.nodePositions.length).toBeGreaterThan(0);
  });

  it("should fully validate Trash Sorting game", () => {
    const parseResult = GameDefinitionSchema.safeParse(trashSortingGame);
    expect(parseResult.success).toBe(true);

    const refValidation = validateGameReferences(trashSortingGame);
    expect(refValidation.valid).toBe(true);
    expect(refValidation.errors).toEqual([]);

    expect(trashSortingGame.rules.instruction).toBe("ごみを すてろ！");
    expect(trashSortingGame.objects.some((o) => o.id === "obj_trash")).toBe(true);
    expect(trashSortingGame.objects.some((o) => o.id === "obj_trashcan")).toBe(true);
  });

  it("should fully validate Dodge Rock game", () => {
    const parseResult = GameDefinitionSchema.safeParse(dodgeRockGame);
    expect(parseResult.success).toBe(true);

    const refValidation = validateGameReferences(dodgeRockGame);
    expect(refValidation.valid).toBe(true);
    expect(refValidation.errors).toEqual([]);

    expect(dodgeRockGame.rules.instruction).toBe("いわを さけろ！");
    expect(dodgeRockGame.rules.timeUpRule.type).toBe("TIMEOUT_CLEAR");
    expect(dodgeRockGame.objects.some((o) => o.id === "obj_player")).toBe(true);
  });
});
