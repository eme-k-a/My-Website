// Offsets are relative to the rail's authored gaze. Holding the mouse never changes rail progress.
import { useMuseum } from '../../app/store';
import { progress, rig } from './progress';
import { SETTLE } from './settle';

export function createDragLook() {
  const angles = { yaw: 0, pitch: 0 };
  let anchor: { track: string; target: number; scroll: number } | null = null;
  let press: { id: number; x: number; y: number; dragged: boolean } | null = null;
  let suppressClick = false;

  function available() {
    const state = useMuseum.getState();
    return (
      state.ready &&
      !state.openId &&
      !state.contextLost &&
      !rig.glide &&
      !rig.teleport &&
      Math.abs(progress.target - progress.current) < SETTLE.progress &&
      !document.querySelector('dialog[open]')
    );
  }

  function reset() {
    anchor = null;
    press = null;
    angles.yaw = angles.pitch = 0;
    delete document.documentElement.dataset.dragLooking;
  }

  function sample() {
    if (
      anchor &&
      (!available() ||
        anchor.track !== progress.track ||
        anchor.target !== progress.target ||
        anchor.scroll !== window.scrollY)
    )
      reset();
    return anchor ? angles : null;
  }

  function install(wake: () => void) {
    function down(e: PointerEvent) {
      suppressClick = false;
      if (e.pointerType !== 'mouse' || !e.isPrimary || e.button !== 0 || !available()) return;
      if (
        !(e.target instanceof Element) ||
        !e.target.closest('#app') ||
        e.target.closest(
          'a,button,input,select,textarea,summary,header,nav,dialog,[data-card],[contenteditable="true"]',
        )
      )
        return;
      press = { id: e.pointerId, x: e.clientX, y: e.clientY, dragged: false };
    }
    function move(e: PointerEvent) {
      if (press?.id !== e.pointerId) return;
      if (!(e.buttons & 1) || !available()) {
        press = null;
        delete document.documentElement.dataset.dragLooking;
        return;
      }
      const dx = e.clientX - press.x,
        dy = e.clientY - press.y;
      if (!press.dragged && Math.hypot(dx, dy) < 5) return;
      press.dragged = true;
      suppressClick = true;
      document.documentElement.dataset.dragLooking = '';
      anchor ??= { track: progress.track, target: progress.target, scroll: window.scrollY };
      const yaw = angles.yaw - dx * 0.0045;
      angles.yaw = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      angles.pitch = Math.max(-Math.PI / 3, Math.min(Math.PI / 3, angles.pitch - dy * 0.0045));
      press.x = e.clientX;
      press.y = e.clientY;
      wake();
    }
    function end() {
      press = null;
      delete document.documentElement.dataset.dragLooking;
    }
    function click(e: MouseEvent) {
      if (!suppressClick || !e.detail) return;
      suppressClick = false;
      e.preventDefault();
      e.stopImmediatePropagation();
    }
    function key(e: KeyboardEvent) {
      if (e.key === 'Escape' && anchor) {
        reset();
        wake();
      }
    }
    const listeners = new AbortController();
    const capture = { capture: true, signal: listeners.signal };
    window.addEventListener('pointerdown', down, capture);
    window.addEventListener('pointermove', move, capture);
    window.addEventListener('pointerup', end, capture);
    window.addEventListener('pointercancel', end, capture);
    window.addEventListener('blur', end, { signal: listeners.signal });
    window.addEventListener('click', click, capture);
    window.addEventListener('keydown', key, capture);
    return () => {
      listeners.abort();
      reset();
    };
  }
  return { install, sample };
}
