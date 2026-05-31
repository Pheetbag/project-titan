export interface StorageService {
  save(file: Buffer, filename: string): Promise<string>;
}

export const STORAGE_SERVICE = 'STORAGE_SERVICE';
