import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { MongooseModule, getModelToken, getConnectionToken } from '@nestjs/mongoose';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import mongoose, { Model } from 'mongoose';
import { setupTestContainers, teardownTestContainers, truncateCollections } from '../../test/setup-testcontainers';
import { OrdersModule } from './orders.module';
import { AppErrorFilter } from '../filters/app-error.filter';
import { OutboxEvent } from '../outbox/schemas/outbox-event.schema';

describe('Order Transitions (Integration)', () => {
  let app: INestApplication;
  let moduleRef: TestingModule;
  let outboxModel: Model<OutboxEvent>;

  beforeAll(async () => {
    const { mongoUri, rabbitUri } = await setupTestContainers();

    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [() => ({ MONGODB_URI: mongoUri, RABBITMQ_URI: rabbitUri })],
        }),
        MongooseModule.forRoot(mongoUri),
        OrdersModule,
      ],
      providers: [{ provide: APP_FILTER, useClass: AppErrorFilter }],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalFilters(new AppErrorFilter());
    await app.init();

    outboxModel = moduleRef.get<Model<OutboxEvent>>(getModelToken(OutboxEvent.name));
  }, 60000);

  afterAll(async () => {
    await app?.close();
    await teardownTestContainers();
  });

  beforeEach(async () => {
    const connection = moduleRef.get<mongoose.Connection>(getConnectionToken() as string) ||
      mongoose.connection;
    if (connection.readyState === 1) {
      await truncateCollections(connection);
    }
  });

  async function createOrder() {
    const res = await request(app.getHttpServer())
      .post('/orders')
      .send({ price: 100, quantity: 1, product_id: 'p1', customer_id: 'c1', seller_id: 's1' })
      .expect(201);
    return res.body;
  }

  it('should update status with valid transition and create outbox event', async () => {
    const order = await createOrder();

    const res = await request(app.getHttpServer())
      .patch(`/orders/${order._id}`)
      .send({ status: 'Accepted' })
      .expect(200);

    expect(res.body.status).toBe('Accepted');

    // Verify outbox event was created
    const events = await outboxModel.find({ aggregateId: order._id }).lean();
    expect(events).toHaveLength(1);
    expect(events[0].eventType).toBe('OrderStatusChanged');
    expect(events[0].payload).toMatchObject({
      order_id: order._id,
      previous_status: 'Created',
      new_status: 'Accepted',
    });
  });

  it('should return 422 for invalid transition', async () => {
    const order = await createOrder();

    await request(app.getHttpServer())
      .patch(`/orders/${order._id}`)
      .send({ status: 'Shipped' })
      .expect(422);

    // Verify no outbox event was created
    const events = await outboxModel.find({ aggregateId: order._id }).lean();
    expect(events).toHaveLength(0);
  });

  it('should return 404 for non-existent order', async () => {
    await request(app.getHttpServer())
      .patch('/orders/507f1f77bcf86cd799439011')
      .send({ status: 'Accepted' })
      .expect(404);
  });

  it('should walk through full valid transition path', async () => {
    const order = await createOrder();

    await request(app.getHttpServer())
      .patch(`/orders/${order._id}`)
      .send({ status: 'Accepted' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/orders/${order._id}`)
      .send({ status: 'Shipping in progress' })
      .expect(200);

    const res = await request(app.getHttpServer())
      .patch(`/orders/${order._id}`)
      .send({ status: 'Shipped' })
      .expect(200);

    expect(res.body.status).toBe('Shipped');

    // Verify 3 outbox events
    const events = await outboxModel.find({ aggregateId: order._id }).lean();
    expect(events).toHaveLength(3);
  });
});
