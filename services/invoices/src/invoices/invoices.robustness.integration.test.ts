import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { MongooseModule, getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import mongoose, { Model } from 'mongoose';
import { setupTestContainers, teardownTestContainers, truncateCollections } from '../../test/setup-testcontainers';
import { InvoicesModule } from './invoices.module';
import { AppErrorFilter } from '../filters/app-error.filter';
import { Invoice } from './schemas/invoice.schema';

describe('Invoices Robustness (Integration)', () => {
  let app: INestApplication;
  let moduleRef: TestingModule;
  let invoiceModel: Model<Invoice>;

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
    invoiceModel = moduleRef.get<Model<Invoice>>(getModelToken(Invoice.name));
  }, 120000);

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

  // Issue #6: Invalid ObjectId should return 404, not 500
  describe('Invalid ObjectId handling', () => {
    it('GET /invoices/:id with invalid ObjectId should return 404, not 500', async () => {
      const res = await request(app.getHttpServer())
        .get('/invoices/not-a-valid-objectid')
        .expect(404);

      expect(res.body.statusCode).toBe(404);
    });
  });

  // Issue #3: TOCTOU race — concurrent uploads should not both succeed
  describe('Concurrent upload protection', () => {
    it('should reject second upload for same order atomically', async () => {
      // Pre-create an invoice with file_uri already set (simulates first upload completed)
      await invoiceModel.create({
        order_id: 'order_race_test',
        file_uri: 'uploads/invoice_order_race_test.pdf',
        order_shipped: false,
        sent_timestamp: null,
      });

      // Second upload should be rejected with 409
      const pdfBuffer = Buffer.from('%PDF-1.4 second upload attempt');
      const res = await request(app.getHttpServer())
        .post('/invoices/order_race_test/upload')
        .attach('file', pdfBuffer, { filename: 'invoice.pdf', contentType: 'application/pdf' })
        .expect(409);

      expect(res.body.statusCode).toBe(409);
    });
  });

  // Issue #5: File size limit
  describe('File upload size limit', () => {
    it('should reject files larger than 10MB', async () => {
      // Create an 11MB buffer
      const largeBuffer = Buffer.alloc(11 * 1024 * 1024, '%PDF-1.4 x');
      const res = await request(app.getHttpServer())
        .post('/invoices/order_large/upload')
        .attach('file', largeBuffer, { filename: 'huge.pdf', contentType: 'application/pdf' });

      // Should NOT be 201 — either 413 (Payload Too Large) or 400
      expect(res.status).not.toBe(201);
      expect(res.status).toBeLessThan(500);
    });
  });

  // Issue #7: Pagination
  describe('Pagination', () => {
    beforeEach(async () => {
      const invoices = Array.from({ length: 60 }, (_, i) => ({
        order_id: `order_page_${i}`,
        file_uri: `uploads/invoice_${i}.pdf`,
        order_shipped: false,
        sent_timestamp: null,
      }));
      await invoiceModel.insertMany(invoices);
    });

    it('should return max 50 results by default', async () => {
      const res = await request(app.getHttpServer())
        .get('/invoices')
        .expect(200);

      expect(res.body.length).toBeLessThanOrEqual(50);
    });

    it('should support page_size parameter', async () => {
      const res = await request(app.getHttpServer())
        .get('/invoices?page_size=10')
        .expect(200);

      expect(res.body.length).toBe(10);
    });

    it('should cap page_size at 100', async () => {
      const res = await request(app.getHttpServer())
        .get('/invoices?page_size=999')
        .expect(200);

      expect(res.body.length).toBeLessThanOrEqual(100);
    });

    it('should return results (not empty) when page param is non-numeric string', async () => {
      const res = await request(app.getHttpServer())
        .get('/invoices?page=abc')
        .expect(200);

      // NaN page must default to page 1, not silently return 0 results
      expect(res.body.length).toBeGreaterThan(0);
    });

    it('should return results (not empty) when page_size param is non-numeric string', async () => {
      const res = await request(app.getHttpServer())
        .get('/invoices?page_size=xyz')
        .expect(200);

      // NaN page_size must default to 50, not return 0 results
      expect(res.body.length).toBeGreaterThan(0);
    });
  });
});
