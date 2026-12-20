import { describe, expect, it } from 'vitest';
import { localStorageToFile } from './file';

describe('file helpers', () => {
  it('rebuilds a File from the stored base64 payload', () => {
    const file = localStorageToFile({
      name: 'resume.pdf',
      size: 4,
      type: 'application/pdf',
      body: 'data:application/pdf;base64,Zm9v',
      lastModified: 1,
    });
    expect(file.name).toBe('resume.pdf');
    expect(file.type).toBe('application/pdf');
  });
});
