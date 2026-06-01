import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Query,
  Body,
  HttpCode,
  UsePipes,
} from '@nestjs/common';
import { OrdersService } from './orders.service';
import { createOrderSchema } from './dto/create-order.dto';
import { updateOrderStatusSchema, UpdateOrderStatusDto } from './dto/update-order-status.dto';
import { ZodValidationPipe } from '../pipes/zod-validation.pipe';

@Controller('orders')
export class OrdersController {
  constructor(private readonly ordersService: OrdersService) {}

  @Post()
  @HttpCode(201)
  @UsePipes(new ZodValidationPipe(createOrderSchema))
  async create(@Body() body: unknown) {
    return this.ordersService.create(body as Parameters<OrdersService['create']>[0]);
  }

  @Get()
  async findAll(
    @Query('seller_id') sellerId?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    const parsedPage = page ? parseInt(page, 10) : 1;
    const parsedPageSize = pageSize ? parseInt(pageSize, 10) : 50;
    return this.ordersService.findAll(
      sellerId,
      Number.isNaN(parsedPage) ? 1 : parsedPage,
      Number.isNaN(parsedPageSize) ? 50 : parsedPageSize,
    );
  }

  @Get(':id')
  async findById(@Param('id') id: string) {
    return this.ordersService.findById(id);
  }

  @Patch(':id')
  async updateStatus(
    @Param('id') id: string,
    @Body(new ZodValidationPipe(updateOrderStatusSchema)) body: UpdateOrderStatusDto,
  ) {
    return this.ordersService.updateStatus(id, body.status);
  }
}
