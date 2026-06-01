import { NestFactory } from '@nestjs/core';
import { MicroserviceOptions, Transport } from '@nestjs/microservices';
import { Logger } from 'nestjs-pino';
import { ORDER_EVENTS_EXCHANGE, ORDER_ROUTING_KEYS } from '@project-titan/types';
import { AppModule } from './app.module';
import { INVOICE_DLX, INVOICE_ORDER_EVENTS_QUEUE } from './messaging.constants';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(app.get(Logger));
  app.enableShutdownHooks();

  app.connectMicroservice<MicroserviceOptions>({
    transport: Transport.RMQ,
    options: {
      urls: [process.env.RABBITMQ_URI || 'amqp://guest:guest@localhost:5672'],
      queue: INVOICE_ORDER_EVENTS_QUEUE,
      queueOptions: {
        durable: true,
        arguments: {
          'x-dead-letter-exchange': INVOICE_DLX,
        },
      },
      exchange: ORDER_EVENTS_EXCHANGE,
      exchangeType: 'topic',
      routingKey: ORDER_ROUTING_KEYS.shipped,
      noAck: false,
    },
  });

  await app.startAllMicroservices();
  const port = process.env.PORT || 3000;
  await app.listen(port);
}
bootstrap();
