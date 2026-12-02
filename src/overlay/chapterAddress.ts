import { create } from 'zustand';

export const useChapterAddress = create(() => ({ insertion: 0 }));
export const tileDepth = (insertion: number) => 0.183 - insertion * 0.105;
