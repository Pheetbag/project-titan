import { Injectable } from '@nestjs/common';
import { StorageService } from './storage.interface';

@Injectable()
export class CloudStorageAdapter implements StorageService {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async save(_file: Buffer, _filename: string): Promise<string> {
    // TODO: Implement cloud storage (S3, GCS, etc.) — WIP, not yet connected
    throw new Error(
      'CloudStorageAdapter is not yet implemented. ' +
      'Configure a cloud storage provider (S3, GCS, etc.) before deploying to production.',
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  async delete(_fileUri: string): Promise<void> {
    // TODO: Implement cloud storage deletion — WIP
    throw new Error(
      'CloudStorageAdapter is not yet implemented. ' +
      'Configure a cloud storage provider (S3, GCS, etc.) before deploying to production.',
    );
  }
}
