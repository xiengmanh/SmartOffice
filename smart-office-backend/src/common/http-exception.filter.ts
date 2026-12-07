import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';

const CODES: Record<number, string> = {
  400: 'BAD_REQUEST', 401: 'UNAUTHORIZED', 403: 'FORBIDDEN', 404: 'NOT_FOUND', 409: 'CONFLICT', 422: 'UNPROCESSABLE', 429: 'TOO_MANY_REQUESTS', 503: 'SERVICE_UNAVAILABLE',
};

/** Lỗi nghiệp vụ có mã máy đọc được (ví dụ BOOKING_CONFLICT) để Mobile không phải so chuỗi tiếng Việt. */
export class AppHttpException extends HttpException {
  constructor(status: number, message: string, public readonly code: string) {
    super({ statusCode: status, message, error: { code } }, status);
  }
}

/** Phản hồi lỗi thống nhất: { statusCode, message, error: { code } }. Không lộ stack trace hay chi tiết nội bộ. */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger('HTTP');
  catch(exception: unknown, host: ArgumentsHost) {
    const response = host.switchToHttp().getResponse();
    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let message: string | string[] = 'Dịch vụ đang gặp lỗi. Vui lòng thử lại sau.';
    let code: string | undefined;
    if (exception instanceof HttpException) {
      status = exception.getStatus();
      const body = exception.getResponse() as any;
      message = typeof body === 'string' ? body : body?.message ?? exception.message;
      code = typeof body?.error === 'object' ? body.error.code : undefined;
    } else {
      this.logger.error(exception instanceof Error ? exception.stack ?? exception.message : String(exception));
    }
    response.status(status).json({ statusCode: status, message, error: { code: code ?? CODES[status] ?? 'ERROR' } });
  }
}
