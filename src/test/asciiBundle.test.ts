import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';

const distDir = path.resolve(__dirname, '../../dist');
const injectPath = path.join(distDir, 'inject.js');

describe('production bundle encoding', () => {
  it('keeps inject.js ASCII-only and parseable as a classic script', () => {
    if (!fs.existsSync(injectPath)) {
      execFileSync('npx', ['webpack', '--config', 'webpack.prod.js'], {
        cwd: path.resolve(__dirname, '../..'),
        stdio: 'inherit',
      });
    }

    const buffer = fs.readFileSync(injectPath);
    expect(buffer.subarray(0, 3).equals(Buffer.from([0xef, 0xbb, 0xbf]))).toBe(
      false,
    );
    expect([...buffer].every((byte) => byte <= 127)).toBe(true);

    const source = buffer.toString('utf8');
    expect(() => new Function(source)).not.toThrow();
    expect(() => new Function(buffer.toString('latin1'))).not.toThrow();
  });
});
