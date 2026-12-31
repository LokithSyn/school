import { Body, Controller, Get, Post, Res } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { Response } from 'express';
import { Model } from 'mongoose';
import { endSession, startSession } from './auth';
import { User, caseInsensitive } from './schemas';

@Controller()
export class AuthController {
  constructor(@InjectModel(User.name) private users: Model<User>) {}

  @Get('login')
  form(@Res() res: Response) {
    res.render('login', { title: 'Staff login', error: null });
  }

  @Post('login')
  async login(@Body() body: any, @Res() res: Response) {
    const login = String(body?.login ?? '').trim();
    // Employee IDs cannot contain "@" (see the admin form), so the two never clash.
    const query = login.includes('@')
      ? this.users.findOne({ email: login.toLowerCase() })
      : this.users.findOne({ employeeId: login }).collation(caseInsensitive);
    const user = login ? await query : null;
    if (!user || !(await bcrypt.compare(String(body?.password ?? ''), user.passwordHash))) {
      return res.status(401).render('login', { title: 'Staff login', error: 'Wrong email, employee ID or password.' });
    }
    startSession(res, user.id);
    res.redirect(user.role === 'admin' ? '/admin' : '/teacher');
  }

  @Post('logout')
  logout(@Res() res: Response) {
    endSession(res);
    res.redirect('/');
  }
}
