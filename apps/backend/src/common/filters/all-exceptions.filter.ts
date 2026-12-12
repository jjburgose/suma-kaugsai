import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Request, Response } from 'express';

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request & { id?: string }>();

    const isHttp = exception instanceof HttpException;
    const statusCode = isHttp ? exception.getStatus() : HttpStatus.INTERNAL_SERVER_ERROR;

    let code = 'INTERNAL_SERVER_ERROR';
    let message = 'Ha ocurrido un error interno inesperado.';
    let details: unknown[] | undefined;

    if (isHttp) {
      const resBody = exception.getResponse();
      if (typeof resBody === 'string') {
        message = resBody;
        code = HttpStatus[statusCode] || 'HTTP_ERROR';
      } else if (typeof resBody === 'object' && resBody !== null) {
        const body = resBody as Record<string, unknown>;
        code = typeof body.code === 'string' ? body.code : HttpStatus[statusCode] || 'HTTP_ERROR';
        if (Array.isArray(body.message)) {
          message = 'Error de validación en los datos enviados.';
          details = body.message;
        } else if (typeof body.message === 'string') {
          message = body.message;
        }
      }
    } else if (exception instanceof Error) {
      this.logger.error(
        {
          requestId: request.id,
          path: request.url,
          method: request.method,
          errorName: exception.name,
        },
        exception.message,
      );
    }

    response.status(statusCode).json({
      error: {
        code,
        message,
        ...(details ? { details } : {}),
        statusCode,
        requestId: request.id || 'n/a',
        timestamp: new Date().toISOString(),
      },
    });
  }
}
