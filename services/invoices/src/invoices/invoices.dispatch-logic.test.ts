import { describe, it, expect } from 'vitest';
import { InvoicesService } from './invoices.service';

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
});
