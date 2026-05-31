import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { MongooseModule, getConnectionToken } from '@nestjs/mongoose';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import mongoose from 'mongoose';
import { setupTestContainers, teardownTestContainers, truncateCollections } from '../../test/setup-testcontainers';
import { OrdersModule } from './orders.module';
import { AppErrorFilter } from '../filters/app-error.filter';

describe('Orders Controller (Integration)', () => {
  let app: INestApplication;
  let moduleRef: TestingModule;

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

  const validOrder = {
    price: 149.99,
    quantity: 2,
    product_id: 'prod_88321',
    customer_id: 'cust_4490',
    seller_id: 'sell_102',
  };

  describe('POST /orders', () => {
    it('should create an order and return 201', async () => {
      const res = await request(app.getHttpServer())
        .post('/orders')
        .send(validOrder)
        .expect(201);

      expect(res.body).toMatchObject({
        price: 149.99,
        quantity: 2,
        product_id: 'prod_88321',
        customer_id: 'cust_4490',
        seller_id: 'sell_102',
        status: 'Created',
      });
      expect(res.body._id).toBeDefined();
    });

    it('should return 400 for invalid body', async () => {
      await request(app.getHttpServer())
        .post('/orders')
        .send({ price: -1 })
        .expect(400);
    });
  });

  describe('GET /orders/:id', () => {
    it('should return a persisted order', async () => {
      const createRes = await request(app.getHttpServer())
        .post('/orders')
        .send(validOrder)
        .expect(201);

      const res = await request(app.getHttpServer())
        .get(`/orders/${createRes.body._id}`)
        .expect(200);

      expect(res.body._id).toBe(createRes.body._id);
      expect(res.body.status).toBe('Created');
    });

    it('should return 404 for non-existent order', async () => {
      await request(app.getHttpServer())
        .get('/orders/507f1f77bcf86cd799439011')
        .expect(404);
    });
  });
});
