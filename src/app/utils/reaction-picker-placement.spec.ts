import { placeReactionPicker } from './reaction-picker-placement';

const button = (left: number, top: number, size = 26) =>
  ({ left, top, right: left + size, bottom: top + size, width: size, height: size }) as DOMRect;

describe('placeReactionPicker', () => {
  const phone = { width: 360, height: 640 };

  it('fits the width of a narrow screen with margins', () => {
    const p = placeReactionPicker(button(20, 500), phone);
    expect(p.width).toBe(344);
    expect(p.left).toBe(8);
  });

  it('caps the width at 360px on wide screens and starts at the button', () => {
    const p = placeReactionPicker(button(100, 500), { width: 1280, height: 800 });
    expect(p.width).toBe(360);
    expect(p.left).toBe(100);
  });

  it('shifts left when the button is near the right edge', () => {
    const p = placeReactionPicker(button(1200, 500), { width: 1280, height: 800 });
    expect(p.left + p.width).toBe(1272);
  });

  it('opens upward when there is more room above, capped to that room', () => {
    const p = placeReactionPicker(button(20, 500), phone);
    expect(p.opensUp).toBeTrue();
    expect(p.top).toBe(500 - 6);
    expect(p.maxHeight).toBe(280);
  });

  it('opens downward when there is more room below', () => {
    const p = placeReactionPicker(button(20, 100), phone);
    expect(p.opensUp).toBeFalse();
    expect(p.top).toBe(126 + 6);
    expect(p.maxHeight).toBe(280);
  });

  it('limits the height to the room on the chosen side', () => {
    const p = placeReactionPicker(button(20, 150), { width: 360, height: 300 });
    // above: 150 - 6 - 8 = 136; below: 300 - 176 - 6 - 8 = 110
    expect(p.opensUp).toBeTrue();
    expect(p.top).toBe(150 - 6);
    expect(p.maxHeight).toBe(136);
  });
});
