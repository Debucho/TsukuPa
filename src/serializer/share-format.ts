import { GameDefinitionSchema, type GameDefinition } from "../schemas/game.js";
import { parseGameFromHash } from "./codec.js";

/**
 * 共有URLの新しい形式 (`#g=...`、2026-12-03 オーナー決定。docs/share-url-length-design.md 案A)
 * 項目名を短い名前に置き換えてから、ブラウザ標準の deflate-raw で圧縮し、URL に使える base64url にする
 * Discord のメッセージの上限 (2,000文字) に収まるようにするため。これまでの `#game=` (lz-string) も読める
 */

/** 新しい形式のハッシュのキー */
export const SHARE_HASH_KEY = "g";

/**
 * 項目名の対応表 (この順番の番号を36進数にしたものが短い名前になる)
 * **一度公開したら、順番を変えたり消したりしない。** 項目を足すときは末尾に足す
 * (足さなかった項目名も "~" を付けてそのまま残るので、壊れはしない。tests で表の漏れを検査する)
 */
export const SHARE_KEY_TABLE: readonly string[] = [
  "actions", "angleDeg", "assets", "author", "axis", "backgroundColor", "bass", "bgm", "bpm", "clearSoundId",
  "collider", "comparison", "conditions", "counterId", "counters", "decay", "description", "duration", "editor", "events",
  "expected", "extra", "failSoundId", "frameIndex", "frameRate", "frames", "frequency", "frequencyChange", "height", "id",
  "initialValue", "instruction", "instrument", "isTrigger", "label", "lastActiveMode", "layer", "lead", "length", "localCounter",
  "max", "measures", "message", "metadata", "min", "moveType", "movement", "name", "nodePositions", "note",
  "notes", "objectId", "objects", "offsetX", "offsetY", "operation", "operator", "palette", "percussion", "property",
  "rules", "scaleX", "scaleY", "screen", "soundEffects", "soundId", "speed", "spriteId", "sprites", "startAnimationStopped",
  "step", "targetId", "targetObjectId", "targetValue", "threshold", "timeLimitSeconds", "timeUpRule", "title", "tracks", "trigger",
  "type", "value", "velocity", "version", "viewport", "visible", "volume", "waveType", "width", "withObjectId",
  "wrap", "x", "y", "zoom",
];

/** 表にない項目名に付ける印 (短い名前は 0-9a-z だけなので重ならない) */
const ESCAPE = "~";

const TO_SHORT = new Map(SHARE_KEY_TABLE.map((key, i) => [key, i.toString(36)]));
const FROM_SHORT = new Map(SHARE_KEY_TABLE.map((key, i) => [i.toString(36), key]));

/** 項目名を短い名前にする (表にない名前は "~" を付けて残す) */
export function shortenKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(shortenKeys);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => [TO_SHORT.get(k) ?? `${ESCAPE}${k}`, shortenKeys(v)])
    );
  }
  return value;
}

/** 短い名前を元の項目名に戻す */
export function expandKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(expandKeys);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value).map(([k, v]) => {
        if (k.startsWith(ESCAPE)) return [k.slice(ESCAPE.length), expandKeys(v)];
        const key = FROM_SHORT.get(k);
        if (key === undefined) throw new Error(`Unknown short key in share data: ${k}`);
        return [key, expandKeys(v)];
      })
    );
  }
  return value;
}

/**
 * 読み込むゲームのデータの大きさの上限 (文字数・バイト数。2026-12-03 オーナー決定)
 * ほかの人から受け取った URL やファイルが極端に大きくて画面が固まるのを防ぐ。ツクパのゲームは大きくても数十KB
 */
export const MAX_GAME_DATA_LENGTH = 1_000_000;

/** 展開しながら大きさを数え、上限を超えたら途中でやめる (小さなデータが巨大に膨らむのを防ぐ) */
async function inflateLimited(bytes: Uint8Array): Promise<Uint8Array> {
  const reader = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(new DecompressionStream("deflate-raw")).getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_GAME_DATA_LENGTH) {
      await reader.cancel();
      throw new Error("Share data is too large");
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

async function pipe(bytes: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  // ArrayBuffer に載せ直す (SharedArrayBuffer の型を Blob が受け付けないため)
  const out = new Blob([new Uint8Array(bytes)]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(out).arrayBuffer());
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(text: string): Uint8Array {
  const b64 = text.replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

/**
 * 共有URLのハッシュ (`#g=...`) を作る。スキーマ検査に通らないゲームでは例外を投げる
 */
export async function encodeShareHash(game: GameDefinition): Promise<string> {
  return encodeShareData(GameDefinitionSchema.parse(game));
}

/**
 * スキーマ検査をせずに、同じ方法でハッシュを作る (入力のエラーがある間の、長さの目安に使う)
 */
export async function encodeShareData(value: unknown): Promise<string> {
  const json = JSON.stringify(shortenKeys(value));
  const packed = await pipe(new TextEncoder().encode(json), new CompressionStream("deflate-raw"));
  return `#${SHARE_HASH_KEY}=${toBase64Url(packed)}`;
}

/**
 * 共有URLのハッシュからゲームを読む。`#g=` (新しい形式) と、これまでの `#game=`・`#<圧縮データ>` を受け付ける
 * ハッシュが空なら null。読めないデータは例外を投げる
 */
export async function decodeShareHash(hash: string): Promise<GameDefinition | null> {
  const body = hash.startsWith("#") ? hash.slice(1) : hash;
  if (!body) return null;
  if (body.length > MAX_GAME_DATA_LENGTH) throw new Error("Share data is too large");
  const encoded = new URLSearchParams(body).get(SHARE_HASH_KEY);
  if (encoded === null) return parseGameFromHash(hash);
  const bytes = await inflateLimited(fromBase64Url(encoded));
  return GameDefinitionSchema.parse(expandKeys(JSON.parse(new TextDecoder().decode(bytes))));
}

/** Discord のメッセージの上限 (文字数)。共有URLがこれを超えると、Discord では送れない */
export const DISCORD_MESSAGE_LIMIT = 2000;
