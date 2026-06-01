import {
  ExceptionFilter,
  Catch,
  ArgumentsHost,
  HttpException,
} from '@nestjs/common';
import { Response } from 'express';
import { AppError } from '@project-titan/errors';
import mongoose from 'mongoose';

@Catch()
export class AppErrorFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    if (exception instanceof AppError) {
      response.status(exception.statusCode).json(exception.toJSON());
      return;
    }

    if (exception instanceof mongoose.Error.CastError) {
      response.status(404).json({
        error: 'NotFoundError',
        message: 'Resource not found',
        statusCode: 404,
      });
      return;
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const exResponse = exception.getResponse();
      response.status(status).json(
        typeof exResponse === 'string'
          ? { error: 'HttpException', message: exResponse, statusCode: status }
          : exResponse,
      );
      return;
    }

    response.status(500).json({
      error: 'InternalServerError',
      message: 'An unexpected error occurred',
      statusCode: 500,
    });
  }
}
