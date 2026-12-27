import { create } from 'zustand';

/** The tower mark under the pointer: its event id, and the pointer position in client pixels. */
export const useHover = create<{ id?: string; x: number; y: number }>()(() => ({ x: 0, y: 0 }));
