import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { MongooseModule, getConnectionToken } from '@nestjs/mongoose';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import mongoose from 'mongoose';
import { setupTestContainers, teardownTestContainers, truncateCollections } from '../../test/setup-testcontainers';
import { InvoicesModule } from './invoices.module';
import { AppErrorFilter } from '../filters/app-error.filter';

describe('Invoice Upload (Integration)', () => {
  let app: INestApplication;
  let moduleRef: TestingModule;

  beforeAll(async () => {
    const { mongoUri } = await setupTestContainers();

    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          load: [() => ({ MONGODB_URI: mongoUri, RABBITMQ_URI: 'amqp://guest:guest@localhost:5672', NODE_ENV: 'development' })],
        }),
        MongooseModule.forRoot(mongoUri),
        InvoicesModule,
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

  it('should upload a PDF and create invoice record with file_uri', async () => {
    const pdfBuffer = Buffer.from('%PDF-1.4 test content');

    const res = await request(app.getHttpServer())
      .post('/invoices/order_123/upload')
      .attach('file', pdfBuffer, { filename: 'invoice.pdf', contentType: 'application/pdf' })
      .expect(201);

    expect(res.body.order_id).toBe('order_123');
    expect(res.body.file_uri).toContain('uploads/');
    expect(res.body.order_shipped).toBe(false);
    expect(res.body.sent_timestamp).toBeNull();
  });

  it('should return 400 for non-PDF upload', async () => {
    const txtBuffer = Buffer.from('not a pdf');

    await request(app.getHttpServer())
      .post('/invoices/order_456/upload')
      .attach('file', txtBuffer, { filename: 'doc.txt', contentType: 'text/plain' })
      .expect(400);
  });

  it('should return 409 for duplicate upload', async () => {
    const pdfBuffer = Buffer.from('%PDF-1.4 test');

    await request(app.getHttpServer())
      .post('/invoices/order_789/upload')
      .attach('file', pdfBuffer, { filename: 'invoice.pdf', contentType: 'application/pdf' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/invoices/order_789/upload')
      .attach('file', pdfBuffer, { filename: 'invoice.pdf', contentType: 'application/pdf' })
      .expect(409);
  });

  it('should retrieve invoice by ID', async () => {
    const pdfBuffer = Buffer.from('%PDF-1.4 test');

    const createRes = await request(app.getHttpServer())
      .post('/invoices/order_get_test/upload')
      .attach('file', pdfBuffer, { filename: 'invoice.pdf', contentType: 'application/pdf' })
      .expect(201);

    const res = await request(app.getHttpServer())
      .get(`/invoices/${createRes.body._id}`)
      .expect(200);

    expect(res.body._id).toBe(createRes.body._id);
    expect(res.body.order_id).toBe('order_get_test');
  });

  it('should filter invoices by order_id', async () => {
    const pdfBuffer = Buffer.from('%PDF-1.4 test');

    await request(app.getHttpServer())
      .post('/invoices/order_filter_A/upload')
      .attach('file', pdfBuffer, { filename: 'invoice.pdf', contentType: 'application/pdf' });
    await request(app.getHttpServer())
      .post('/invoices/order_filter_B/upload')
      .attach('file', pdfBuffer, { filename: 'invoice.pdf', contentType: 'application/pdf' });

    const res = await request(app.getHttpServer())
      .get('/invoices?order_id=order_filter_A')
      .expect(200);

    expect(res.body).toHaveLength(1);
    expect(res.body[0].order_id).toBe('order_filter_A');
  });
});
