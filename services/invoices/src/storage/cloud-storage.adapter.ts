import { Injectable } from '@nestjs/common';
import { StorageService } from './storage.interface';

@Injectable()
export class CloudStorageAdapter implements StorageService {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async save(_file: Buffer, _filename: string): Promise<string> {
    throw new Error('Cloud storage not implemented — use LocalStorageAdapter for development');
  }
}
