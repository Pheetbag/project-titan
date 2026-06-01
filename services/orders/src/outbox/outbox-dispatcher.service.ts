import { Injectable, Inject, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ClientProxy } from '@nestjs/microservices';
import { Interval } from '@nestjs/schedule';
import { lastValueFrom } from 'rxjs';
import { OutboxEvent } from './schemas/outbox-event.schema';
import { OrderStatus, ORDER_ROUTING_KEYS } from '@project-titan/types';
import { OutboxStatus } from './outbox-status.enum';

@Injectable()
export class OutboxDispatcherService {
  private readonly logger = new Logger(OutboxDispatcherService.name);

  constructor(
    @InjectModel(OutboxEvent.name) private readonly outboxModel: Model<OutboxEvent>,
    @Inject('ORDERS_RMQ_CLIENT') private readonly rmqClient: ClientProxy,
  ) {}

  @Interval(2000)
  async pollAndPublish(): Promise<void> {
    const staleThreshold = new Date(Date.now() - 5 * 60 * 1000);

    // Process all available events in this poll cycle
    while (true) {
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

      if (!event) break;

      try {
        const newStatus = (event.payload as Record<string, unknown>).new_status;
        const routingKey = newStatus === OrderStatus.Shipped
          ? ORDER_ROUTING_KEYS.shipped
          : ORDER_ROUTING_KEYS.statusChanged;

        await lastValueFrom(this.rmqClient.emit(routingKey, event.payload));

        await this.outboxModel.updateOne(
          { _id: event._id },
          { $set: { status: OutboxStatus.Processed } },
        );
      } catch (error: unknown) {
        this.logger.error(
          { eventId: event._id, error },
          'Failed to publish outbox event — will be retried on next poll',
        );
        // Leave in Processing status; stale lock recovery will re-queue it
        break;
      }
    }
  }
}
