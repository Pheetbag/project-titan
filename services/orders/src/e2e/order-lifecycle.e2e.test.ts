import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { MongooseModule, getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import mongoose, { Model } from 'mongoose';
import { setupTestContainers, teardownTestContainers, truncateCollections } from '../../test/setup-testcontainers';
import { OrdersModule } from '../orders/orders.module';
import { AppErrorFilter } from '../filters/app-error.filter';
import { OutboxEvent } from '../outbox/schemas/outbox-event.schema';

describe('Order Lifecycle E2E', () => {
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
  }, 120000);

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

  it('should complete full order lifecycle: Created → Accepted → ShippingInProgress → Shipped', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/orders')
      .send({ price: 99.99, quantity: 1, product_id: 'p1', customer_id: 'c1', seller_id: 's1' })
      .expect(201);

    const orderId = createRes.body._id;
    expect(createRes.body.status).toBe('Created');

    await request(app.getHttpServer())
      .patch(`/orders/${orderId}`)
      .send({ status: 'Accepted' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/orders/${orderId}`)
      .send({ status: 'Shipping in progress' })
      .expect(200);

    const shippedRes = await request(app.getHttpServer())
      .patch(`/orders/${orderId}`)
      .send({ status: 'Shipped' })
      .expect(200);

    expect(shippedRes.body.status).toBe('Shipped');

    const events = await outboxModel.find({ aggregateId: orderId }).sort({ createdAt: 1 }).lean();
    expect(events).toHaveLength(3);
    expect(events[0].payload).toMatchObject({ previous_status: 'Created', new_status: 'Accepted' });
    expect(events[1].payload).toMatchObject({ previous_status: 'Accepted', new_status: 'Shipping in progress' });
    expect(events[2].payload).toMatchObject({ previous_status: 'Shipping in progress', new_status: 'Shipped' });
  });

  it('should reject invalid transitions from terminal states', async () => {
    const createRes = await request(app.getHttpServer())
      .post('/orders')
      .send({ price: 50, quantity: 1, product_id: 'p2', customer_id: 'c2', seller_id: 's2' })
      .expect(201);

    await request(app.getHttpServer())
      .patch(`/orders/${createRes.body._id}`)
      .send({ status: 'Rejected' })
      .expect(200);

    await request(app.getHttpServer())
      .patch(`/orders/${createRes.body._id}`)
      .send({ status: 'Accepted' })
      .expect(422);
  });
});
