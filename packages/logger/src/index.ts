import { Module, DynamicModule } from '@nestjs/common';
import { LoggerModule as PinoLoggerModule } from 'nestjs-pino';

@Module({})
export class LoggerModule {
  static forRoot(): DynamicModule {
    return {
      module: LoggerModule,
      imports: [
        PinoLoggerModule.forRoot({
          pinoHttp: {
            transport:
              process.env.NODE_ENV !== 'production'
                ? { target: 'pino-pretty', options: { colorize: true } }
                : undefined,
            autoLogging: true,
            genReqId: (req) =>
              (req.headers['x-request-id'] as string) || crypto.randomUUID(),
          },
        }),
      ],
      exports: [PinoLoggerModule],
    };
  }
}
