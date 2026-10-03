import LZString from "lz-string";
import { GameDefinitionSchema, type GameDefinition } from "../schemas/game.js";

/**
 * シリアライズ＆圧縮の統計情報
 */
export interface CompressionStats {
  /** 整形済みJSONのサイズ (bytes) */
  prettyJsonBytes: number;
  /** コンパクトJSONのサイズ (bytes) */
  compactJsonBytes: number;
  /** LZString URLエンコード圧縮後の文字列長 (characters/bytes) */
  compressedChars: number;
  /** 圧縮率 (%) */
  compressionRatio: number;
  /** URL埋め込み安全性（目安: 8KB以下であればモダンブラウザ・SNSシェアで安全） */
  isUrlSafeSize: boolean;
}

/**
 * GameDefinition をコンパクトJSON文字列に変換
 */
export function serializeToCompactJson(game: GameDefinition): string {
  // スキーマバリデーションを実施してからシリアライズ
  const validated = GameDefinitionSchema.parse(game);
  return JSON.stringify(validated);
}

/**
 * コンパクトJSON文字列から GameDefinition を復元・検証
 */
export function deserializeFromCompactJson(json: string): GameDefinition {
  const parsed = JSON.parse(json);
  return GameDefinitionSchema.parse(parsed);
}

/**
 * ゲームデータを URLセーフな圧縮文字列（lz-string）にエンコード
 */
export function compressGameToUrlSafe(game: GameDefinition): string {
  const json = serializeToCompactJson(game);
  return LZString.compressToEncodedURIComponent(json);
}

/**
 * URLセーフな圧縮文字列からゲームデータをデコード・復元・検証
 */
export function decompressGameFromUrlSafe(compressed: string): GameDefinition {
  const json = LZString.decompressFromEncodedURIComponent(compressed);
  if (!json) {
    throw new Error("Failed to decompress game data: Invalid or corrupted compressed string");
  }
  return deserializeFromCompactJson(json);
}

/**
 * ゲームデータの圧縮統計とURLサイズ適合性を測定
 */
export function calculateCompressionStats(game: GameDefinition): CompressionStats {
  const prettyJson = JSON.stringify(game, null, 2);
  const compactJson = serializeToCompactJson(game);
  const compressed = compressGameToUrlSafe(game);

  const prettyJsonBytes = new TextEncoder().encode(prettyJson).length;
  const compactJsonBytes = new TextEncoder().encode(compactJson).length;
  const compressedChars = compressed.length;
  const compressionRatio = Number(((1 - compressedChars / compactJsonBytes) * 100).toFixed(1));

  // 一般的なブラウザURL上限（最大2000〜8000文字程度）
  // 8192文字（8KB）未満であれば各種プラットフォームで安全にURLハッシュ共有可能
  const isUrlSafeSize = compressedChars <= 8192;

  return {
    prettyJsonBytes,
    compactJsonBytes,
    compressedChars,
    compressionRatio,
    isUrlSafeSize,
  };
}
