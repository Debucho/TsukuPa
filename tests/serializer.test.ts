import { describe, it, expect } from "vitest";
import {
  serializeToCompactJson,
  deserializeFromCompactJson,
  compressGameToUrlSafe,
  decompressGameFromUrlSafe,
  calculateCompressionStats,
} from "../src/serializer/index.js";
import { watermelonBashGame, trashSortingGame, dodgeRockGame } from "../src/fixtures/index.js";

describe("Serializer and Compression Module", () => {
  const games = [
    { name: "Watermelon Bash (Clicker)", data: watermelonBashGame },
    { name: "Trash Sorting (Drag & Drop)", data: trashSortingGame },
    { name: "Dodge Rock (Survival)", data: dodgeRockGame },
  ];

  games.forEach(({ name, data }) => {
    it(`should reversibly compress and decompress ${name} without data loss`, () => {
      // 1. JSON ↔ Compact JSON 相互変換検証
      const compactJson = serializeToCompactJson(data);
      expect(typeof compactJson).toBe("string");
      const restoredFromJson = deserializeFromCompactJson(compactJson);
      expect(restoredFromJson).toEqual(data);

      // 2. URL Safe lz-string 圧縮・復元検証
      const compressed = compressGameToUrlSafe(data);
      expect(typeof compressed).toBe("string");
      expect(compressed.length).toBeGreaterThan(0);

      const decompressed = decompressGameFromUrlSafe(compressed);
      expect(decompressed).toEqual(data);
    });

    it(`should satisfy URL-safe size constraints for ${name}`, () => {
      const stats = calculateCompressionStats(data);

      console.log(`[Size Stats: ${name}]`);
      console.log(` - Pretty JSON:     ${stats.prettyJsonBytes} bytes`);
      console.log(` - Compact JSON:    ${stats.compactJsonBytes} bytes`);
      console.log(` - LZ-String URL:   ${stats.compressedChars} chars`);
      console.log(` - Compression:     ${stats.compressionRatio}%`);

      // 非圧縮で50KB以内（要件）
      expect(stats.compactJsonBytes).toBeLessThan(50 * 1024);

      // 圧縮後にURL安全サイズ（<= 8192文字、実測で1〜3KB程度）
      expect(stats.isUrlSafeSize).toBe(true);
      expect(stats.compressedChars).toBeLessThan(8192);
    });
  });

  it("should throw an error when decompressing invalid or corrupted string", () => {
    expect(() => {
      decompressGameFromUrlSafe("InvalidCompressedGarbage!!!");
    }).toThrow();
  });
});
