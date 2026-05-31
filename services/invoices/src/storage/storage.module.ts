import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { STORAGE_SERVICE } from './storage.interface';
import { LocalStorageAdapter } from './local-storage.adapter';
import { CloudStorageAdapter } from './cloud-storage.adapter';

@Module({
  providers: [
    {
      provide: STORAGE_SERVICE,
      useFactory: (config: ConfigService) => {
        const env = config.get<string>('NODE_ENV', 'development');
        if (env === 'production') {
          return new CloudStorageAdapter();
        }
        return new LocalStorageAdapter();
      },
      inject: [ConfigService],
    },
  ],
  exports: [STORAGE_SERVICE],
})
export class StorageModule {}
