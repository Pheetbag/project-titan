import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { MongooseModule, getModelToken, getConnectionToken } from '@nestjs/mongoose';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER } from '@nestjs/core';
import mongoose, { Model } from 'mongoose';
import { setupTestContainers, teardownTestContainers, truncateCollections } from '../../test/setup-testcontainers';
import { InvoicesModule } from './invoices.module';
import { AppErrorFilter } from '../filters/app-error.filter';
import { Invoice } from './schemas/invoice.schema';

describe('Invoice Dispatch (Integration)', () => {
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

  it('should set sent_timestamp immediately when uploading PDF for already-shipped order', async () => {
    // Pre-create an invoice record with order_shipped = true (simulating event arrived first)
    await invoiceModel.create({
      order_id: 'order_shipped_first',
      order_shipped: true,
      file_uri: null,
      sent_timestamp: null,
    });

    const pdfBuffer = Buffer.from('%PDF-1.4 test');
    const res = await request(app.getHttpServer())
      .post('/invoices/order_shipped_first/upload')
      .attach('file', pdfBuffer, { filename: 'invoice.pdf', contentType: 'application/pdf' })
      .expect(201);

    expect(res.body.sent_timestamp).not.toBeNull();
    expect(res.body.order_shipped).toBe(true);
  });

  it('should NOT dispatch when uploading PDF if order is not yet shipped', async () => {
    const pdfBuffer = Buffer.from('%PDF-1.4 test');
    const res = await request(app.getHttpServer())
      .post('/invoices/order_not_shipped/upload')
      .attach('file', pdfBuffer, { filename: 'invoice.pdf', contentType: 'application/pdf' })
      .expect(201);

    expect(res.body.sent_timestamp).toBeNull();
    expect(res.body.order_shipped).toBe(false);
  });
});
