import { BadRequestException, Body, Controller, Get, Param, Post, Res, UseGuards } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { Response } from 'express';
import { Model } from 'mongoose';
import { Roles } from './auth';
import { ClassRoom, Lesson, Subject, User } from './schemas';
import { optionalDate, optionalText, text } from './util';

@Controller('admin')
@UseGuards(Roles('admin'))
export class AdminController {
  constructor(
    @InjectModel(User.name) private users: Model<User>,
    @InjectModel(ClassRoom.name) private classes: Model<ClassRoom>,
    @InjectModel(Subject.name) private subjects: Model<Subject>,
    @InjectModel(Lesson.name) private lessons: Model<Lesson>,
  ) {}

  @Get()
  async index(@Res() res: Response) {
    const [teachers, classes, subjects] = await Promise.all([
      this.users.find({ role: 'teacher' }).sort('name').lean(),
      this.classes.find().sort('name').collation({ locale: 'en', numericOrdering: true }).lean(),
      this.subjects.find().sort('name').lean(),
    ]);
    res.render('admin', { title: 'Admin', teachers, classes, subjects });
  }

  @Post('teachers')
  async addTeacher(@Body() body: any, @Res() res: Response) {
    const password = String(body?.password ?? '');
    if (password.length < 8) throw new BadRequestException('Password must be at least 8 characters.');
    const employeeId = optionalText(body?.employeeId, 'Employee ID', 30);
    if (employeeId.includes('@')) throw new BadRequestException('Employee ID cannot contain "@".');
    await this.users.create({
      name: text(body?.name, 'Name'),
      email: text(body?.email, 'Email').toLowerCase(),
      passwordHash: await bcrypt.hash(password, 10),
      role: 'teacher',
      phone: optionalText(body?.phone, 'Phone number', 20),
      employeeId,
      qualification: optionalText(body?.qualification, 'Qualification', 100),
      joiningDate: optionalDate(body?.joiningDate, 'Joining date'),
    });
    res.redirect('/admin');
  }

  @Post('teachers/:id/delete')
  async removeTeacher(@Param('id') id: string, @Res() res: Response) {
    await this.users.deleteOne({ _id: id, role: 'teacher' });
    res.redirect('/admin');
  }

  @Post('classes')
  async addClass(@Body() body: any, @Res() res: Response) {
    await this.classes.create({ name: text(body?.name, 'Class name', 60) });
    res.redirect('/admin');
  }

  @Post('classes/:id/delete')
  async removeClass(@Param('id') id: string, @Res() res: Response) {
    if (await this.subjects.exists({ classId: id })) {
      throw new BadRequestException('Delete the subjects in this class first.');
    }
    await this.classes.deleteOne({ _id: id });
    res.redirect('/admin');
  }

  @Post('subjects')
  async addSubject(@Body() body: any, @Res() res: Response) {
    const room = await this.classes.findById(text(body?.classId, 'Class'));
    if (!room) throw new BadRequestException('Class not found.');
    await this.subjects.create({ name: text(body?.name, 'Subject name', 60), classId: room._id });
    res.redirect('/admin');
  }

  @Post('subjects/:id/delete')
  async removeSubject(@Param('id') id: string, @Res() res: Response) {
    if (await this.lessons.exists({ subjectId: id })) {
      throw new BadRequestException('This subject still has lessons, so it cannot be deleted.');
    }
    await this.subjects.deleteOne({ _id: id });
    res.redirect('/admin');
  }
}
