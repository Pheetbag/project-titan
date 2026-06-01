import { describe, it, expect, vi, beforeEach } from 'vitest';
import { of } from 'rxjs';
import { OutboxDispatcherService } from './outbox-dispatcher.service';
import { OutboxStatus } from './outbox-status.enum';
import { ORDER_ROUTING_KEYS, OrderStatus } from '@project-titan/types';

describe('OutboxDispatcherService contract routing', () => {
  const payload = {
    order_id: 'order_123',
    previous_status: OrderStatus.Accepted,
    new_status: OrderStatus.Shipped,
    timestamp: new Date().toISOString(),
  };

  const outboxModel = {
    findOneAndUpdate: vi.fn(),
    updateOne: vi.fn(),
  };
  const rmqClient = {
    emit: vi.fn(),
  };

  let service: OutboxDispatcherService;

  beforeEach(() => {
    vi.clearAllMocks();

    outboxModel.findOneAndUpdate
      .mockResolvedValueOnce({
        _id: 'evt_1',
        payload,
        status: OutboxStatus.Pending,
      })
      .mockResolvedValueOnce(null);
    outboxModel.updateOne.mockResolvedValue({ acknowledged: true });
    rmqClient.emit.mockReturnValue(of(void 0));

    service = new OutboxDispatcherService(outboxModel as never, rmqClient as never);
  });

  it('emits shipped events using shared provider routing key contract', async () => {
    await service.pollAndPublish();

    expect(rmqClient.emit).toHaveBeenCalledWith(ORDER_ROUTING_KEYS.shipped, payload);
    expect(outboxModel.updateOne).toHaveBeenCalledWith(
      { _id: 'evt_1' },
      { $set: { status: OutboxStatus.Processed } },
    );
  });
});
