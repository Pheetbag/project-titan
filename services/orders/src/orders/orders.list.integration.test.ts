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

describe('Orders List (Integration)', () => {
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
    const connection = moduleRef.get<mongoose.Connection>(getConnectionToken() as string);
    if (connection.readyState === 1) {
      await truncateCollections(connection);
    }
  });

  it('should return only orders for a specific seller', async () => {
    // Create orders for different sellers
    await request(app.getHttpServer())
      .post('/orders')
      .send({ price: 10, quantity: 1, product_id: 'p1', customer_id: 'c1', seller_id: 'seller_A' });
    await request(app.getHttpServer())
      .post('/orders')
      .send({ price: 20, quantity: 2, product_id: 'p2', customer_id: 'c2', seller_id: 'seller_B' });
    await request(app.getHttpServer())
      .post('/orders')
      .send({ price: 30, quantity: 3, product_id: 'p3', customer_id: 'c3', seller_id: 'seller_A' });

    const res = await request(app.getHttpServer())
      .get('/orders?seller_id=seller_A')
      .expect(200);

    expect(res.body).toHaveLength(2);
    res.body.forEach((order: { seller_id: string }) => {
      expect(order.seller_id).toBe('seller_A');
    });
  });

  it('should return all orders without filter', async () => {
    await request(app.getHttpServer())
      .post('/orders')
      .send({ price: 10, quantity: 1, product_id: 'p1', customer_id: 'c1', seller_id: 'seller_A' });
    await request(app.getHttpServer())
      .post('/orders')
      .send({ price: 20, quantity: 2, product_id: 'p2', customer_id: 'c2', seller_id: 'seller_B' });

    const res = await request(app.getHttpServer())
      .get('/orders')
      .expect(200);

    expect(res.body).toHaveLength(2);
  });

  it('should not leak cross-seller data', async () => {
    await request(app.getHttpServer())
      .post('/orders')
      .send({ price: 10, quantity: 1, product_id: 'p1', customer_id: 'c1', seller_id: 'seller_A' });
    await request(app.getHttpServer())
      .post('/orders')
      .send({ price: 20, quantity: 2, product_id: 'p2', customer_id: 'c2', seller_id: 'seller_B' });

    const res = await request(app.getHttpServer())
      .get('/orders?seller_id=seller_B')
      .expect(200);

    expect(res.body).toHaveLength(1);
    expect(res.body[0].seller_id).toBe('seller_B');
  });

  it('should return results (not empty array) when page param is non-numeric string', async () => {
    await request(app.getHttpServer())
      .post('/orders')
      .send({ price: 10, quantity: 1, product_id: 'p1', customer_id: 'c1', seller_id: 's1' });

    const res = await request(app.getHttpServer())
      .get('/orders?page=notanumber')
      .expect(200);

    // NaN page must default to page 1, not silently return 0 results
    expect(res.body.length).toBeGreaterThan(0);
  });

  it('should return results when page_size param is non-numeric string', async () => {
    await request(app.getHttpServer())
      .post('/orders')
      .send({ price: 10, quantity: 1, product_id: 'p1', customer_id: 'c1', seller_id: 's1' });

    const res = await request(app.getHttpServer())
      .get('/orders?page_size=notanumber')
      .expect(200);

    // NaN page_size must default to 50, not return 0 results
    expect(res.body.length).toBeGreaterThan(0);
  });
});
