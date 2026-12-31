import { ArgumentsHost, Catch, ExceptionFilter, HttpException, Logger } from '@nestjs/common';
import { Response } from 'express';

@Catch()
export class PageErrorFilter implements ExceptionFilter {
  private logger = new Logger('Errors');

  catch(error: any, host: ArgumentsHost) {
    const res = host.switchToHttp().getResponse<Response>();
    let status = 500;
    let message = 'Something went wrong. Please try again.';
    if (error instanceof HttpException) {
      status = error.getStatus();
      message = error.message;
    } else if (error?.name === 'CastError') {
      status = 404;
      message = 'Page not found.';
    } else if (error?.code === 11000) {
      status = 409;
      message = 'That name, email or employee ID already exists.';
    } else {
      this.logger.error(error?.stack ?? error);
    }
    if (status === 401) return res.redirect('/login');
    res.status(status).render('error', { title: 'Error', message, user: res.locals.user ?? null });
  }
}
