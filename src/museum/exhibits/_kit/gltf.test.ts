import { beforeEach, describe, expect, it, vi } from 'vitest';

const loadAsync = vi.fn<(url: string) => Promise<unknown>>();
const constructed = vi.fn();

vi.mock('three/examples/jsm/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    constructor() {
      constructed();
    }
    loadAsync = loadAsync;
  },
}));

async function freshModule() {
  vi.resetModules();
  return import('./gltf');
}

describe('useGltf cache (v1.3 pipeline)', () => {
  beforeEach(() => {
    loadAsync.mockReset();
    constructed.mockReset();
  });

  it('creates one loader and loads each URL once', async () => {
    const { loadGltf } = await freshModule();
    loadAsync.mockImplementation((url) => Promise.resolve({ url }));
    const a = loadGltf('/models/a.glb');
    const again = loadGltf('/models/a.glb');
    const b = loadGltf('/models/b.glb');
    expect(again).toBe(a);
    await expect(a).resolves.toEqual({ url: '/models/a.glb' });
    await expect(b).resolves.toEqual({ url: '/models/b.glb' });
    expect(constructed).toHaveBeenCalledTimes(1);
    expect(loadAsync).toHaveBeenCalledTimes(2);
  });

  it('drops a failed load so the next mount retries', async () => {
    const { loadGltf } = await freshModule();
    loadAsync.mockRejectedValueOnce(new Error('404'));
    const failed = loadGltf('/models/missing.glb');
    await expect(failed).rejects.toThrow('404');
    loadAsync.mockResolvedValueOnce({ ok: true });
    const retry = loadGltf('/models/missing.glb');
    expect(retry).not.toBe(failed);
    await expect(retry).resolves.toEqual({ ok: true });
  });

  it('preloading starts the load without an unhandled rejection', async () => {
    const { loadGltf, preloadGltf } = await freshModule();
    loadAsync.mockResolvedValue({ pre: true });
    preloadGltf('/models/p.glb');
    await expect(loadGltf('/models/p.glb')).resolves.toEqual({ pre: true });
    expect(loadAsync).toHaveBeenCalledTimes(1);
  });
});
