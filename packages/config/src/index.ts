import { ConfigModule as NestConfigModule } from '@nestjs/config';
import { DynamicModule, Module } from '@nestjs/common';
import { z } from 'zod';

export const envSchema = z.object({
  MONGODB_URI: z.string().url().startsWith('mongodb'),
  RABBITMQ_URI: z.string().url().startsWith('amqp'),
  PORT: z.coerce.number().int().positive().default(3000),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
});

export type EnvConfig = z.infer<typeof envSchema>;

@Module({})
export class ConfigModule {
  static forRoot(): DynamicModule {
    return {
      module: ConfigModule,
      imports: [
        NestConfigModule.forRoot({
          isGlobal: true,
          validate: (config: Record<string, unknown>) => {
            const result = envSchema.safeParse(config);
            if (!result.success) {
              throw new Error(
                `Config validation failed: ${result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join(', ')}`,
              );
            }
            return result.data;
          },
        }),
      ],
      exports: [NestConfigModule],
    };
  }
}
