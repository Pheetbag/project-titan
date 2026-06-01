export interface StorageService {
  save(file: Buffer, filename: string): Promise<string>;
  delete(fileUri: string): Promise<void>;
}

export const STORAGE_SERVICE = 'STORAGE_SERVICE';
