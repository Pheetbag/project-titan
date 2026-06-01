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

describe('Orders Robustness (Integration)', () => {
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

  // Issue #6: Invalid ObjectId should return 404, not 500
  describe('Invalid ObjectId handling', () => {
    it('GET /orders/:id with invalid ObjectId should return 404, not 500', async () => {
      const res = await request(app.getHttpServer())
        .get('/orders/not-a-valid-objectid')
        .expect(404);

      expect(res.body.statusCode).toBe(404);
    });

    it('PATCH /orders/:id with invalid ObjectId should return 404, not 500', async () => {
      const res = await request(app.getHttpServer())
        .patch('/orders/invalid-id-here')
        .send({ status: 'Accepted' })
        .expect(404);

      expect(res.body.statusCode).toBe(404);
    });
  });

  // Issue #7: Pagination — findAll should respect page/page_size limits
  describe('Pagination', () => {
    beforeEach(async () => {
      // Create 60 orders
      const orders = Array.from({ length: 60 }, (_, i) => ({
        price: 10 + i,
        quantity: 1,
        product_id: `prod_${i}`,
        customer_id: 'cust_1',
        seller_id: 'seller_pagination',
        status: 'Created',
      }));
      const connection = moduleRef.get<mongoose.Connection>(getConnectionToken() as string) ||
        mongoose.connection;
      await connection.collection('orders').insertMany(orders);
    });

    it('should return max 50 results by default (not all 60)', async () => {
      const res = await request(app.getHttpServer())
        .get('/orders?seller_id=seller_pagination')
        .expect(200);

      expect(res.body.length).toBeLessThanOrEqual(50);
    });

    it('should support page_size parameter', async () => {
      const res = await request(app.getHttpServer())
        .get('/orders?seller_id=seller_pagination&page_size=10')
        .expect(200);

      expect(res.body.length).toBe(10);
    });

    it('should support page parameter for offset', async () => {
      const page1 = await request(app.getHttpServer())
        .get('/orders?seller_id=seller_pagination&page=1&page_size=10')
        .expect(200);

      const page2 = await request(app.getHttpServer())
        .get('/orders?seller_id=seller_pagination&page=2&page_size=10')
        .expect(200);

      expect(page1.body.length).toBe(10);
      expect(page2.body.length).toBe(10);
      // Pages should return different orders
      expect(page1.body[0]._id).not.toBe(page2.body[0]._id);
    });

    it('should cap page_size at 100 even if more requested', async () => {
      const res = await request(app.getHttpServer())
        .get('/orders?seller_id=seller_pagination&page_size=500')
        .expect(200);

      expect(res.body.length).toBeLessThanOrEqual(100);
    });
  });
});
