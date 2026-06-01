import { Injectable, Inject } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ClientProxy } from '@nestjs/microservices';
import { Interval } from '@nestjs/schedule';
import { lastValueFrom } from 'rxjs';
import { OutboxEvent } from './schemas/outbox-event.schema';
import { OutboxStatus, OrderStatus } from '@project-titan/types';

@Injectable()
export class OutboxDispatcherService {
  constructor(
    @InjectModel(OutboxEvent.name) private readonly outboxModel: Model<OutboxEvent>,
    @Inject('ORDERS_RMQ_CLIENT') private readonly rmqClient: ClientProxy,
  ) {}

  @Interval(2000)
  async pollAndPublish(): Promise<void> {
    const staleThreshold = new Date(Date.now() - 5 * 60 * 1000);

    const event = await this.outboxModel.findOneAndUpdate(
      {
        $or: [
          { status: OutboxStatus.Pending },
          { status: OutboxStatus.Processing, lockedAt: { $lt: staleThreshold } },
        ],
      },
      { $set: { status: OutboxStatus.Processing, lockedAt: new Date() } },
      { sort: { createdAt: 1 }, returnDocument: 'after' },
    );

    if (!event) return;

    try {
      const newStatus = (event.payload as Record<string, unknown>).new_status;
      const routingKey = `order.${newStatus === OrderStatus.Shipped ? 'shipped' : 'status_changed'}`;

      await lastValueFrom(this.rmqClient.emit(routingKey, event.payload));

      await this.outboxModel.updateOne(
        { _id: event._id },
        { $set: { status: OutboxStatus.Processed } },
      );
    } catch {
      // Will be retried on next poll (stale lock recovery)
    }
  }
}
