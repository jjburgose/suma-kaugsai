import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { Request } from 'express';
import { Observable, map } from 'rxjs';

@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context.switchToHttp().getRequest<Request & { id?: string }>();

    return next.handle().pipe(
      map((payload: unknown) => {
        if (
          payload &&
          typeof payload === 'object' &&
          'data' in payload &&
          'meta' in payload
        ) {
          return payload;
        }

        const pagination =
          payload &&
          typeof payload === 'object' &&
          'pagination' in payload &&
          typeof (payload as Record<string, unknown>).pagination === 'object'
            ? (payload as Record<string, unknown>).pagination
            : undefined;

        return {
          data: payload,
          meta: {
            requestId: req?.id || 'n/a',
            timestamp: new Date().toISOString(),
            ...(pagination ? { pagination } : {}),
          },
        };
      }),
    );
  }
}
