import { Injectable, Inject } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Invoice } from './schemas/invoice.schema';
import { STORAGE_SERVICE, StorageService } from '../storage/storage.interface';
import { NotFoundError, ConflictError, ValidationError } from '@project-titan/errors';

@Injectable()
export class InvoicesService {
  constructor(
    @InjectModel(Invoice.name) private readonly invoiceModel: Model<Invoice>,
    @Inject(STORAGE_SERVICE) private readonly storageService: StorageService,
  ) {}

  async upload(orderId: string, file: Express.Multer.File): Promise<Invoice> {
    if (!file || file.mimetype !== 'application/pdf') {
      throw new ValidationError('File must be a PDF document');
    }

    // Check for existing invoice with file already uploaded
    const existing = await this.invoiceModel.findOne({ order_id: orderId, file_uri: { $ne: null } }).lean().exec();
    if (existing) {
      throw new ConflictError(`Invoice already exists for order ${orderId}`);
    }

    const filename = `invoice_${orderId}.pdf`;
    const fileUri = await this.storageService.save(file.buffer, filename);

    let invoice;
    try {
      // Atomic upsert: only sets file_uri if it's currently null (guards against concurrent requests)
      invoice = await this.invoiceModel.findOneAndUpdate(
        { order_id: orderId, file_uri: null },
        { $set: { file_uri: fileUri } },
        { upsert: true, returnDocument: 'after' },
      ).exec();
    } catch (dbError) {
      // DB write failed — clean up the stored file to avoid orphans
      await this.storageService.delete(fileUri);
      throw dbError;
    }

    if (!invoice) {
      // Another request set file_uri between our check and update
      await this.storageService.delete(fileUri);
      throw new ConflictError(`Invoice already exists for order ${orderId}`);
    }

    // Check dispatch condition
    if (invoice.order_shipped && invoice.file_uri && !invoice.sent_timestamp) {
      const dispatched = await this.invoiceModel.findOneAndUpdate(
        { order_id: orderId, order_shipped: true, file_uri: { $ne: null }, sent_timestamp: null },
        { $set: { sent_timestamp: new Date() } },
        { returnDocument: 'after' },
      ).exec();
      if (dispatched) {
        return dispatched.toObject();
      }
    }

    return invoice.toObject();
  }

  async findById(id: string): Promise<Invoice> {
    const invoice = await this.invoiceModel.findById(id).lean().exec();
    if (!invoice) {
      throw new NotFoundError(`Invoice ${id} not found`);
    }
    return invoice as Invoice;
  }

  async findAll(orderId?: string, page = 1, pageSize = 50): Promise<Invoice[]> {
    const filter = orderId ? { order_id: orderId } : {};
    const safePage = Math.max(1, page);
    const safePageSize = Math.min(Math.max(1, pageSize), 100);
    return this.invoiceModel
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safePageSize)
      .limit(safePageSize)
      .lean()
      .exec() as Promise<Invoice[]>;
  }

  shouldDispatch(invoice: { order_shipped: boolean; file_uri: string | null; sent_timestamp: Date | null }): boolean {
    return invoice.order_shipped === true && invoice.file_uri !== null && invoice.sent_timestamp === null;
  }
}
