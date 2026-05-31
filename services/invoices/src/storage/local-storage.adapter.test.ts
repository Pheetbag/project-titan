import { describe, it, expect } from 'vitest';
import * as fs from 'fs';
import * as path from 'path';
import { LocalStorageAdapter } from './local-storage.adapter';

describe('LocalStorageAdapter', () => {
  const adapter = new LocalStorageAdapter();
  const testDir = path.resolve('./uploads');

  afterEach(() => {
    // Clean up test files
    const testFile = path.join(testDir, 'test_invoice.pdf');
    if (fs.existsSync(testFile)) {
      fs.unlinkSync(testFile);
    }
  });

  it('should write file to disk and return correct file_uri', async () => {
    const buffer = Buffer.from('%PDF-1.4 test content');
    const uri = await adapter.save(buffer, 'test_invoice.pdf');

    expect(uri).toBe('uploads/test_invoice.pdf');
    expect(fs.existsSync(path.join(testDir, 'test_invoice.pdf'))).toBe(true);
  });

  it('should save file contents matching input buffer', async () => {
    const buffer = Buffer.from('%PDF-1.4 exact content here');
    await adapter.save(buffer, 'test_invoice.pdf');

    const saved = await fs.promises.readFile(path.join(testDir, 'test_invoice.pdf'));
    expect(saved.equals(buffer)).toBe(true);
  });
});
