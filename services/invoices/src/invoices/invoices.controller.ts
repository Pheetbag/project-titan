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

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB

@Controller('invoices')
export class InvoicesController {
  constructor(private readonly invoicesService: InvoicesService) {}

  @Post(':orderId/upload')
  @HttpCode(201)
  @UseInterceptors(FileInterceptor('file', {
    storage: undefined,
    limits: { fileSize: MAX_FILE_SIZE },
  }))
  async upload(
    @Param('orderId') orderId: string,
    @UploadedFile() file: Express.Multer.File,
  ) {
    return this.invoicesService.upload(orderId, file);
  }

  @Get()
  async findAll(
    @Query('order_id') orderId?: string,
    @Query('page') page?: string,
    @Query('page_size') pageSize?: string,
  ) {
    const parsedPage = page ? parseInt(page, 10) : 1;
    const parsedPageSize = pageSize ? parseInt(pageSize, 10) : 50;
    return this.invoicesService.findAll(
      orderId,
      Number.isNaN(parsedPage) ? 1 : parsedPage,
      Number.isNaN(parsedPageSize) ? 50 : parsedPageSize,
    );
  }

  @Get(':id')
  async findById(@Param('id') id: string) {
    return this.invoicesService.findById(id);
  }
}
