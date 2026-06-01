import { Injectable } from '@nestjs/common';
import { StorageService } from './storage.interface';
import * as fs from 'fs';
import * as path from 'path';

@Injectable()
export class LocalStorageAdapter implements StorageService {
  private readonly uploadDir = path.resolve('./uploads');

  constructor() {
    if (!fs.existsSync(this.uploadDir)) {
      fs.mkdirSync(this.uploadDir, { recursive: true });
    }
  }

  async save(file: Buffer, filename: string): Promise<string> {
    // Strip any path components to prevent traversal attacks
    const safeFilename = path.basename(filename);
    const filePath = path.join(this.uploadDir, safeFilename);
    await fs.promises.writeFile(filePath, file);
    return `uploads/${safeFilename}`;
  }

  async delete(fileUri: string): Promise<void> {
    const filename = path.basename(fileUri);
    const filePath = path.join(this.uploadDir, filename);
    try {
      await fs.promises.unlink(filePath);
    } catch {
      // Ignore if file doesn't exist (already cleaned or never written)
    }
  }
}
