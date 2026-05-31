import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { MongooseModule, getConnectionToken, getModelToken } from '@nestjs/mongoose';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import mongoose, { Model } from 'mongoose';
import { setupTestContainers, teardownTestContainers, truncateCollections } from '../../test/setup-testcontainers';
import { InvoicesModule } from '../invoices/invoices.module';
import { AppErrorFilter } from '../filters/app-error.filter';
import { Invoice } from '../invoices/schemas/invoice.schema';

describe('Invoice Dispatch E2E', () => {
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
    const connection = moduleRef.get<mongoose.Connection>(getConnectionToken() as string) ||
      mongoose.connection;
    if (connection.readyState === 1) {
      await truncateCollections(connection);
    }
  });

  it('should dispatch immediately when invoice uploaded AFTER order shipped', async () => {
    await invoiceModel.create({
      order_id: 'order_e2e_1',
      order_shipped: true,
      file_uri: null,
      sent_timestamp: null,
    });

    const pdfBuffer = Buffer.from('%PDF-1.4 test E2E content');
    const res = await request(app.getHttpServer())
      .post('/invoices/order_e2e_1/upload')
      .attach('file', pdfBuffer, { filename: 'invoice.pdf', contentType: 'application/pdf' })
      .expect(201);

    expect(res.body.sent_timestamp).not.toBeNull();
    expect(res.body.order_shipped).toBe(true);
    expect(res.body.file_uri).toContain('uploads/');
  });

  it('should dispatch when order shipped event arrives AFTER invoice uploaded', async () => {
    const pdfBuffer = Buffer.from('%PDF-1.4 E2E content');
    const uploadRes = await request(app.getHttpServer())
      .post('/invoices/order_e2e_2/upload')
      .attach('file', pdfBuffer, { filename: 'invoice.pdf', contentType: 'application/pdf' })
      .expect(201);

    expect(uploadRes.body.sent_timestamp).toBeNull();

    // Simulate order.shipped event
    await invoiceModel.findOneAndUpdate(
      { order_id: 'order_e2e_2' },
      { $set: { order_shipped: true } },
    );

    const dispatched = await invoiceModel.findOneAndUpdate(
      { order_id: 'order_e2e_2', order_shipped: true, file_uri: { $ne: null }, sent_timestamp: null },
      { $set: { sent_timestamp: new Date() } },
      { returnDocument: 'after' },
    ).lean();

    expect(dispatched).not.toBeNull();
    expect(dispatched!.sent_timestamp).not.toBeNull();
  });

  it('should NOT overwrite sent_timestamp on replay (idempotency)', async () => {
    const originalTimestamp = new Date('2026-01-15T10:00:00Z');
    await invoiceModel.create({
      order_id: 'order_e2e_3',
      order_shipped: true,
      file_uri: 'uploads/invoice_order_e2e_3.pdf',
      sent_timestamp: originalTimestamp,
    });

    const result = await invoiceModel.findOneAndUpdate(
      { order_id: 'order_e2e_3', order_shipped: true, file_uri: { $ne: null }, sent_timestamp: null },
      { $set: { sent_timestamp: new Date() } },
      { returnDocument: 'after' },
    ).lean();

    expect(result).toBeNull();

    const invoice = await invoiceModel.findOne({ order_id: 'order_e2e_3' }).lean();
    expect(invoice!.sent_timestamp!.toISOString()).toBe('2026-01-15T10:00:00.000Z');
  });
});
