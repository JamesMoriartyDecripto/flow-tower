import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { asYaml } from '../src/app/trace/texts';

describe('asYaml', () => {
  it('shows a string of two lines as a block, one line per row, and parses back to the same data', () => {
    const value = { path: 'src/cart.ts', content: 'export const total = 1;\nexport const tax = 2;\n' };
    const yaml = asYaml(JSON.stringify(value));
    expect(yaml).toBeDefined();
    expect(yaml).toContain('content: |');
    expect(yaml).toContain('\n  export const total = 1;\n');
    expect(yaml).toContain('\n  export const tax = 2;\n');
    expect(yaml).not.toContain('\\n');
    expect(parse(yaml as string)).toEqual(value);
  });

  it('keeps a string longer than 200 characters on one line', () => {
    const long = 'a'.repeat(300);
    const yaml = asYaml(JSON.stringify({ text: long })) as string;
    expect(yaml).toContain(`text: ${long}`);
  });

  it('gives YAML for an array', () => {
    const yaml = asYaml(JSON.stringify(['one', 'two']));
    expect(yaml).toBe('- one\n- two\n');
  });

  it('gives nothing for cut JSON, plain text, a JSON string, a number or null', () => {
    expect(asYaml('{"path": "src/cart.ts", "content": ')).toBeUndefined();
    expect(asYaml('Edited src/cart.ts\n  1 line changed')).toBeUndefined();
    expect(asYaml('"text"')).toBeUndefined();
    expect(asYaml('12')).toBeUndefined();
    expect(asYaml('null')).toBeUndefined();
  });

  it('gives nothing for an array nested too deep for YAML, and YAML for one nested 20 deep', () => {
    expect(asYaml('['.repeat(5000) + ']'.repeat(5000))).toBeUndefined();
    expect(asYaml('['.repeat(20) + ']'.repeat(20))).toEqual(expect.any(String));
  });
});
