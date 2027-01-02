declare module 'troika-three-text' {
  import type { Mesh } from 'three';

  export class Text extends Mesh {
    [key: string]: unknown;
    sync(cb?: () => void): void;
    dispose(): void;
  }

  export function configureTextBuilder(config: { defaultFontURL?: string }): void;

  export class BatchedText extends Mesh {
    [key: string]: unknown;
    add(text: Text): this;
    remove(text: Text): this;
    sync(cb?: () => void): void;
    dispose(): void;
  }
}
