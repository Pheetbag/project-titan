import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { Test, TestingModule } from '@nestjs/testing';
import { MongooseModule, getModelToken, getConnectionToken } from '@nestjs/mongoose';
import { ConfigModule } from '@nestjs/config';
import mongoose, { Model } from 'mongoose';
import { setupTestContainers, teardownTestContainers, truncateCollections } from '../../test/setup-testcontainers';
import { Invoice, InvoiceSchema } from './schemas/invoice.schema';
import { InvoicesConsumer } from './invoices.consumer';

describe('Invoice Consumer (Integration)', () => {
  let moduleRef: TestingModule;
  let invoiceModel: Model<Invoice>;
  let consumer: InvoicesConsumer;

  const mockChannel = {
    ack: vi.fn(),
    nack: vi.fn(),
  };

  const createMockContext = () => ({
    getChannelRef: () => mockChannel,
    getMessage: () => ({}),
    getPattern: () => 'order.shipped',
    getArgs: () => [],
  });

  beforeAll(async () => {
    const { mongoUri } = await setupTestContainers();

    moduleRef = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({ isGlobal: true }),
        MongooseModule.forRoot(mongoUri),
        MongooseModule.forFeature([{ name: Invoice.name, schema: InvoiceSchema }]),
      ],
      providers: [InvoicesConsumer],
    }).compile();

    await moduleRef.init();
    invoiceModel = moduleRef.get<Model<Invoice>>(getModelToken(Invoice.name));
    consumer = moduleRef.get(InvoicesConsumer);
  }, 60000);

  afterAll(async () => {
    await moduleRef?.close();
    await teardownTestContainers();
  });

  beforeEach(async () => {
    mockChannel.ack.mockClear();
    mockChannel.nack.mockClear();
    const connection = moduleRef.get<mongoose.Connection>(getConnectionToken() as string);
    if (connection.readyState === 1) {
      await truncateCollections(connection);
    }
  });

  it('should upsert order_shipped: true on consuming order.shipped event', async () => {
    await consumer.handleOrderShipped(
      { order_id: 'order_abc', previous_status: 'ShippingInProgress', new_status: 'Shipped', timestamp: new Date().toISOString() },
      createMockContext() as never,
    );

    const invoice = await invoiceModel.findOne({ order_id: 'order_abc' }).lean();
    expect(invoice).toBeDefined();
    expect(invoice!.order_shipped).toBe(true);
    expect(mockChannel.ack).toHaveBeenCalled();
  });

  it('should set sent_timestamp if file_uri already present', async () => {
    // Pre-create invoice with file_uri
    await invoiceModel.create({
      order_id: 'order_with_file',
      file_uri: 'uploads/invoice_order_with_file.pdf',
      order_shipped: false,
    });

    await consumer.handleOrderShipped(
      { order_id: 'order_with_file', previous_status: 'ShippingInProgress', new_status: 'Shipped', timestamp: new Date().toISOString() },
      createMockContext() as never,
    );

    const invoice = await invoiceModel.findOne({ order_id: 'order_with_file' }).lean();
    expect(invoice!.order_shipped).toBe(true);
    expect(invoice!.sent_timestamp).toBeDefined();
    expect(invoice!.sent_timestamp).not.toBeNull();
  });

  it('should NOT dispatch if file_uri is absent', async () => {
    await consumer.handleOrderShipped(
      { order_id: 'order_no_file', previous_status: 'ShippingInProgress', new_status: 'Shipped', timestamp: new Date().toISOString() },
      createMockContext() as never,
    );

    const invoice = await invoiceModel.findOne({ order_id: 'order_no_file' }).lean();
    expect(invoice!.order_shipped).toBe(true);
    expect(invoice!.sent_timestamp).toBeNull();
  });

  it('should NOT overwrite sent_timestamp on duplicate events (idempotency)', async () => {
    await invoiceModel.create({
      order_id: 'order_idempotent',
      file_uri: 'uploads/invoice.pdf',
      order_shipped: true,
      sent_timestamp: new Date('2026-01-01T00:00:00Z'),
    });

    await consumer.handleOrderShipped(
      { order_id: 'order_idempotent', previous_status: 'ShippingInProgress', new_status: 'Shipped', timestamp: new Date().toISOString() },
      createMockContext() as never,
    );

    const invoice = await invoiceModel.findOne({ order_id: 'order_idempotent' }).lean();
    expect(invoice!.sent_timestamp!.toISOString()).toBe('2026-01-01T00:00:00.000Z');
  });

  it('should NACK (no requeue) on missing order_id — permanent error', async () => {
    await consumer.handleOrderShipped(
      { order_id: '', previous_status: 'ShippingInProgress', new_status: 'Shipped', timestamp: new Date().toISOString() },
      createMockContext() as never,
    );

    expect(mockChannel.nack).toHaveBeenCalledWith({}, false, false);
  });

  it('should NACK with requeue on transient DB errors — message must not be lost', async () => {
    // Force a DB error by closing the connection temporarily
    const connection = moduleRef.get<mongoose.Connection>(getConnectionToken() as string);
    const originalFindOneAndUpdate = invoiceModel.findOneAndUpdate.bind(invoiceModel);

    // Patch to throw a transient error
    vi.spyOn(invoiceModel, 'findOneAndUpdate').mockImplementationOnce(() => {
      throw new Error('MongoNetworkError: connection reset');
    });

    await consumer.handleOrderShipped(
      { order_id: 'order_transient_error', previous_status: 'ShippingInProgress', new_status: 'Shipped', timestamp: new Date().toISOString() },
      createMockContext() as never,
    );

    // Should NACK with requeue=true so the message is retried
    expect(mockChannel.nack).toHaveBeenCalledWith({}, false, true);

    // Restore
    vi.restoreAllMocks();
    void connection;
    void originalFindOneAndUpdate;
  });
});
