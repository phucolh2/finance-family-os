import { renderHook } from '@testing-library/react';
import { describe, it, expect, beforeEach } from 'vitest';
import { useBodyScrollLock } from './useBodyScrollLock';

describe('useBodyScrollLock', () => {
  beforeEach(() => {
    document.body.style.overflow = '';
    document.body.style.position = '';
    document.body.style.top = '';
    document.body.style.width = '';
  });

  it('keeps body locked across overlapping locks until the final consumer releases', () => {
    const outer = renderHook(({ locked }) => useBodyScrollLock(locked), {
      initialProps: { locked: true },
    });
    const inner = renderHook(({ locked }) => useBodyScrollLock(locked), {
      initialProps: { locked: true },
    });

    expect(document.body.style.overflow).toBe('hidden');
    expect(document.body.style.position).toBe('fixed');

    // Outer releases first while inner exit fade is still active
    outer.rerender({ locked: false });
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.body.style.position).toBe('fixed');

    // Inner finishes exit animation -> restores clean body styles
    inner.rerender({ locked: false });
    expect(document.body.style.overflow).toBe('');
    expect(document.body.style.position).toBe('');

    outer.unmount();
    inner.unmount();
  });
});
