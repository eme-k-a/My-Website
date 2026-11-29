import { describe, expect, it } from 'vitest';
import { CHECK_IN_SECONDS, checkInAt } from './check-in.js';

describe('KlarUp check-in', () => {
  const at = (fraction: number) => checkInAt(fraction * CHECK_IN_SECONDS);

  it('holds the gap, then crosses from the partner before practice resumes', () => {
    expect(at(0)).toEqual({ phase: 0, travel: 0, returned: 0 });
    expect(at(0.29).phase).toBe(0);
    expect(at(0.5).phase).toBe(1);
    expect(at(0.5).travel).toBeCloseTo(0.5);
    expect(at(0.69).returned).toBe(0);
  });

  it('lights the four later sessions in order and holds the finished pose', () => {
    for (const [i, fraction] of [0.71, 0.79, 0.87, 0.95].entries()) {
      expect(at(fraction).phase).toBe(2);
      expect(at(fraction).returned).toBe(i + 1);
    }
    expect(at(2)).toEqual({ phase: 2, travel: 1, returned: 4 });
  });
});
