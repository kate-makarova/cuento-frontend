/**
 * Where the reaction picker goes on screen (position: fixed, CSS px). Always anchored by `top`: when it
 * opens upward, `top` is its bottom edge and it is lifted by its own height (translateY(-100%)).
 * Never `bottom`: fixed bottom offsets count from the layout viewport, which mobile browsers make taller
 * than the screen when a page is wider than the phone.
 */
export interface PickerPlacement {
  left: number;
  width: number;
  top: number;
  opensUp: boolean;
  maxHeight: number;
}

const MARGIN = 8;
const GAP = 6;
const MAX_WIDTH = 360;
const MAX_HEIGHT = 280;

/**
 * Places the picker next to its "+" button, inside the visible screen: as wide as fits (up to 360px),
 * right edge on the button's right edge so it grows to the left (shifted right only when that would
 * cross the left edge of the screen), and opening up or down, whichever side has
 * more room, with its height capped to that room (it scrolls inside).
 * `screen` is the phone-visible size (documentElement.clientWidth/Height), not window.innerWidth,
 * which grows when a page is wider than the phone.
 */
export function placeReactionPicker(button: DOMRect, screen: { width: number; height: number }): PickerPlacement {
  const width = Math.min(MAX_WIDTH, screen.width - 2 * MARGIN);
  const left = Math.max(MARGIN, Math.min(button.right - width, screen.width - width - MARGIN));

  const roomAbove = button.top - GAP - MARGIN;
  const roomBelow = screen.height - button.bottom - GAP - MARGIN;
  if (roomBelow > roomAbove) {
    return { left, width, top: button.bottom + GAP, opensUp: false, maxHeight: Math.min(MAX_HEIGHT, roomBelow) };
  }
  return { left, width, top: button.top - GAP, opensUp: true, maxHeight: Math.min(MAX_HEIGHT, roomAbove) };
}
