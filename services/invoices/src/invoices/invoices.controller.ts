import {
  Controller,
  Get,
  Post,
  Param,
  Query,
  HttpCode,
  UseInterceptors,
  UploadedFile,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { InvoicesService } from './invoices.service';

@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  @Post(':orderId/upload')
  @HttpCode(201)
  @UseInterceptors(FileInterceptor('file', { storage: undefined }))
  async upload(
    @Param('orderId') orderId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.invoicesService.upload(orderId, file);
  }

  @Get()
  async findAll(@Query('order_id') orderId?: string) {
    return this.invoicesService.findAll(orderId);
  }

  @Get(':id')
  async findById(@Param('id') id: string) {
    return this.invoicesService.findById(id);
  }
}
