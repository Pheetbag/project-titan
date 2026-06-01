import { describe, it, expect, vi } from 'vitest';
import { InvoicesService } from './invoices.service';
import { STORAGE_SERVICE } from '../storage/storage.interface';

describe('InvoicesService dispatch logic', () => {
  describe('shouldDispatch', () => {
    // Create a minimal instance to test the pure method
    const service = Object.create(InvoicesService.prototype) as InvoicesService;

    it('should return true when order_shipped is true AND file_uri is set AND sent_timestamp is null', () => {
      expect(
        service.shouldDispatch({
          order_shipped: true,
          file_uri: 'uploads/invoice.pdf',
          sent_timestamp: null,
        }),
      ).toBe(true);
    });

    it('should return false when order_shipped is false', () => {
      expect(
        service.shouldDispatch({
          order_shipped: false,
          file_uri: 'uploads/invoice.pdf',
          sent_timestamp: null,
        }),
      ).toBe(false);
    });

    it('should return false when file_uri is null', () => {
      expect(
        service.shouldDispatch({
          order_shipped: true,
          file_uri: null,
          sent_timestamp: null,
        }),
      ).toBe(false);
    });

    it('should return false when sent_timestamp is already set', () => {
      expect(
        service.shouldDispatch({
          order_shipped: true,
          file_uri: 'uploads/invoice.pdf',
          sent_timestamp: new Date(),
        }),
      ).toBe(false);
    });

    it('should return false when all conditions are false', () => {
      expect(
        service.shouldDispatch({
          order_shipped: false,
          file_uri: null,
          sent_timestamp: null,
        }),
      ).toBe(false);
    });
  });

  describe('upload — orphaned file cleanup on DB failure', () => {
    it('should delete the stored file if the DB write fails', async () => {
      const mockStorageSave = vi.fn().mockResolvedValue('uploads/invoice_order_db_fail.pdf');
      const mockStorageDelete = vi.fn().mockResolvedValue(undefined);
      const mockFindOne = vi.fn().mockResolvedValue(null);
      const mockFindOneAndUpdate = vi.fn().mockRejectedValue(new Error('MongoError: write conflict'));

      const service = Object.create(InvoicesService.prototype) as InvoicesService;
      // Inject mocks via the private fields (testing the contract, not the internals)
      Object.assign(service, {
        invoiceModel: {
          findOne: () => ({ lean: () => ({ exec: mockFindOne }) }),
          findOneAndUpdate: () => ({ exec: mockFindOneAndUpdate }),
        },
        storageService: {
          save: mockStorageSave,
          delete: mockStorageDelete,
        } satisfies { save: typeof mockStorageSave; delete: typeof mockStorageDelete },
      });

      const mockFile = {
        buffer: Buffer.from('%PDF-1.4'),
        mimetype: 'application/pdf',
      } as Express.Multer.File;

      await expect(service.upload('order_db_fail', mockFile)).rejects.toThrow();

      // Storage must have been called then cleaned up
      expect(mockStorageSave).toHaveBeenCalled();
      expect(mockStorageDelete).toHaveBeenCalledWith('uploads/invoice_order_db_fail.pdf');
    });
  });
});

// Extend STORAGE_SERVICE token usage for type checking only
void STORAGE_SERVICE;
