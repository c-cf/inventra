import type { KeyboardEvent } from "react";

/** A key that belongs to an input method (Zhuyin, Pinyin, …) still composing text. */
export function isComposing(event: KeyboardEvent): boolean {
  // 229: what Safari reports for keys the input method takes.
  return event.nativeEvent.isComposing || event.keyCode === 229;
}
