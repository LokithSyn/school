import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Response } from 'express';
import { Model } from 'mongoose';
import { ClassRoom, Lesson, Subject } from './schemas';
import { youtubeEmbed } from './util';

@Controller()
export class PublicController {
  constructor(
    @InjectModel(ClassRoom.name) private classes: Model<ClassRoom>,
    @InjectModel(Subject.name) private subjects: Model<Subject>,
    @InjectModel(Lesson.name) private lessons: Model<Lesson>,
  ) {}

  @Get()
  async home(@Res() res: Response) {
    const classes = await this.classes.find().sort('name').collation({ locale: 'en', numericOrdering: true }).lean();
    res.render('home', { title: 'Classes', classes });
  }

  @Get('classes/:id')
  async classPage(@Param('id') id: string, @Res() res: Response) {
    const room = await this.classes.findById(id).lean();
    if (!room) throw new NotFoundException('Class not found.');
    const subjects = await this.subjects.find({ classId: room._id }).sort('name').lean();
    const lessons = await this.lessons
      .find({ subjectId: { $in: subjects.map((s) => s._id) }, published: true })
      .sort('-createdAt')
      .lean();
    res.render('class', { title: room.name, room, subjects, lessons });
  }

  @Get('lessons/:id')
  async lesson(@Param('id') id: string, @Res() res: Response) {
    const lesson = await this.lessons.findOne({ _id: id, published: true }).lean();
    if (!lesson) throw new NotFoundException('Lesson not found.');
    res.render('lesson', { title: lesson.title, lesson, embed: youtubeEmbed });
  }
}
