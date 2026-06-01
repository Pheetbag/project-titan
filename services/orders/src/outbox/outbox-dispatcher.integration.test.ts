import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { MongooseModule, getModelToken, getConnectionToken } from '@nestjs/mongoose';
import { ConfigModule } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ClientsModule, Transport } from '@nestjs/microservices';
import { ORDER_EVENTS_EXCHANGE } from '@project-titan/types';
import mongoose, { Model } from 'mongoose';
import { setupTestContainers, teardownTestContainers, truncateCollections } from '../../test/setup-testcontainers';
import { OutboxEvent, OutboxEventSchema } from './schemas/outbox-event.schema';
import { OutboxService } from './outbox.service';
import { OutboxDispatcherService } from './outbox-dispatcher.service';
import { OutboxStatus } from '../outbox/outbox-status.enum';

describe('Outbox Dispatcher (Integration)', () => {
  let moduleRef: TestingModule;
  let outboxModel: Model<OutboxEvent>;
  let dispatcher: OutboxDispatcherService;

  beforeAll(async () => {
    const { mongoUri, rabbitUri } = await setupTestContainers();

    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        MongooseModule.forRoot(mongoUri),
        MongooseModule.forFeature([{ name: OutboxEvent.name, schema: OutboxEventSchema }]),
        ScheduleModule.forRoot(),
        ClientsModule.register([
          {
            name: 'ORDERS_RMQ_CLIENT',
            transport: Transport.RMQ,
            options: {
              urls: [rabbitUri],
              exchange: ORDER_EVENTS_EXCHANGE,
              exchangeType: 'topic',
              wildcards: true,
            },
          },
        ]),
      ],
      providers: [OutboxService, OutboxDispatcherService],
    }).compile();

    await moduleRef.init();
    outboxModel = moduleRef.get<Model<OutboxEvent>>(getModelToken(OutboxEvent.name));
    dispatcher = moduleRef.get(OutboxDispatcherService);
  }, 60000);

  afterAll(async () => {
    await moduleRef?.close();
    await teardownTestContainers();
  });

  beforeEach(async () => {
    const connection = moduleRef.get<mongoose.Connection>(getConnectionToken() as string);
    if (connection.readyState === 1) {
      await truncateCollections(connection);
    }
  });

  it('should poll PENDING events and mark as PROCESSED', async () => {
    await outboxModel.create({
      aggregateId: 'order_123',
      eventType: 'OrderStatusChanged',
      payload: { order_id: 'order_123', previous_status: 'Accepted', new_status: 'Shipped' },
      status: OutboxStatus.Pending,
    });

    await dispatcher.pollAndPublish();

    const event = await outboxModel.findOne({ aggregateId: 'order_123' }).lean();
    expect(event?.status).toBe(OutboxStatus.Processed);
  });

  it('should process ALL pending events in a single pollAndPublish call, not just one', async () => {
    const events = Array.from({ length: 5 }, (_, i) => ({
      aggregateId: `order_batch_${i}`,
      eventType: 'OrderStatusChanged',
      payload: { order_id: `order_batch_${i}`, previous_status: 'Created', new_status: 'Accepted' },
      status: OutboxStatus.Pending,
    }));
    await outboxModel.insertMany(events);

    await dispatcher.pollAndPublish();

    const processed = await outboxModel.find({ status: OutboxStatus.Processed }).lean();
    expect(processed).toHaveLength(5);
  });

  it('should recover stuck PROCESSING events (locked > 5 min)', async () => {
    const staleTime = new Date(Date.now() - 6 * 60 * 1000);
    await outboxModel.create({
      aggregateId: 'order_456',
      eventType: 'OrderStatusChanged',
      payload: { order_id: 'order_456', previous_status: 'Created', new_status: 'Accepted' },
      status: OutboxStatus.Processing,
      lockedAt: staleTime,
    });

    await dispatcher.pollAndPublish();

    const event = await outboxModel.findOne({ aggregateId: 'order_456' }).lean();
    expect(event?.status).toBe(OutboxStatus.Processed);
  });
});
