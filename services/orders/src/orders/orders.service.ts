import { Injectable } from '@nestjs/common';
import { InjectModel, InjectConnection } from '@nestjs/mongoose';
import { Model, Connection } from 'mongoose';
import { Order } from './schemas/order.schema';
import { CreateOrderDto } from './dto/create-order.dto';
import { OrderStatus } from '@project-titan/types';
import { NotFoundError, InvalidTransitionError, ConflictError } from '@project-titan/errors';
import { validateTransition } from './orders.state-machine';
import { OutboxService } from '../outbox/outbox.service';

@Injectable()
export class OrdersService {
  constructor(
    @InjectModel(Order.name) private readonly orderModel: Model<Order>,
    @InjectConnection() private readonly connection: Connection,
    private readonly outboxService: OutboxService,
  ) {}

  async create(dto: CreateOrderDto): Promise<Order> {
    const order = await this.orderModel.create({
      ...dto,
      status: OrderStatus.Created,
    });
    return order.toObject();
  }

  async findById(id: string): Promise<Order> {
    const order = await this.orderModel.findById(id).lean().exec();
    if (!order) {
      throw new NotFoundError(`Order ${id} not found`);
    }
    return order as Order;
  }

  async findAll(sellerId?: string, page = 1, pageSize = 50): Promise<Order[]> {
    const filter = sellerId ? { seller_id: sellerId } : {};
    const safePage = Math.max(1, page);
    const safePageSize = Math.min(Math.max(1, pageSize), 100);
    return this.orderModel
      .find(filter)
      .sort({ createdAt: -1 })
      .skip((safePage - 1) * safePageSize)
      .limit(safePageSize)
      .lean()
      .exec() as Promise<Order[]>;
  }

  async updateStatus(id: string, newStatus: OrderStatus): Promise<Order> {
    const session = await this.connection.startSession();
    session.startTransaction();

    try {
      const order = await this.orderModel.findById(id).session(session).exec();
      if (!order) {
        throw new NotFoundError(`Order ${id} not found`);
      }

      const currentStatus = order.status as OrderStatus;
      if (!validateTransition(currentStatus, newStatus)) {
        throw new InvalidTransitionError(
          `Cannot transition from ${currentStatus} to ${newStatus}`,
        );
      }

      order.status = newStatus;
      await order.save({ session });

      await this.outboxService.createEvent(
        session,
        order._id.toString(),
        'OrderStatusChanged',
        {
          order_id: order._id.toString(),
          previous_status: currentStatus,
          new_status: newStatus,
          timestamp: new Date(),
        },
      );

      await session.commitTransaction();
      return order.toObject();
    } catch (error: unknown) {
      await session.abortTransaction();
      if (
        error instanceof NotFoundError ||
        error instanceof InvalidTransitionError
      ) {
        throw error;
      }
      if (
        error instanceof Error &&
        'errorLabels' in error &&
        Array.isArray((error as { errorLabels: string[] }).errorLabels) &&
        (error as { errorLabels: string[] }).errorLabels.includes('TransientTransactionError')
      ) {
        throw new ConflictError('Concurrent modification detected, please retry');
      }
      throw error;
    } finally {
      session.endSession();
    }
  }
}
