import {
  BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Req, Res, UseGuards,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Response } from 'express';
import { Model } from 'mongoose';
import { AppRequest, Roles } from './auth';
import { ClassRoom, Lesson, Subject } from './schemas';
import { parseLinks, text } from './util';

@Controller('teacher')
@UseGuards(Roles('teacher', 'admin'))
export class TeacherController {
  constructor(
    @InjectModel(ClassRoom.name) private classes: Model<ClassRoom>,
    @InjectModel(Subject.name) private subjects: Model<Subject>,
    @InjectModel(Lesson.name) private lessons: Model<Lesson>,
  ) {}

  /** Teachers manage their own lessons; admins can manage any. */
  private async owned(id: string, req: AppRequest) {
    const filter = req.user!.role === 'admin' ? { _id: id } : { _id: id, teacherId: req.user!._id };
    const lesson = await this.lessons.findOne(filter);
    if (!lesson) throw new NotFoundException('Lesson not found.');
    return lesson;
  }

  private async subjectOptions() {
    const subjects = await this.subjects.find().populate<{ classId: ClassRoom }>('classId').lean();
    return subjects
      .map((s) => ({ id: String(s._id), label: `${s.classId?.name} — ${s.name}` }))
      .sort((a, b) => a.label.localeCompare(b.label, 'en', { numeric: true }));
  }

  private async fields(body: any) {
    const subject = await this.subjects.findById(text(body?.subjectId, 'Subject'));
    if (!subject) throw new BadRequestException('Subject not found.');
    const links = parseLinks(body?.linkTitle, body?.linkUrl);
    const published = body?.published === 'on';
    if (published && !links.length) throw new BadRequestException('Add at least one link before publishing.');
    return {
      title: text(body?.title, 'Title'),
      description: String(body?.description ?? '').trim().slice(0, 2000),
      subjectId: subject._id,
      links,
      published,
    };
  }

  @Get()
  async index(@Req() req: AppRequest, @Res() res: Response) {
    const [lessons, subjects, classes] = await Promise.all([
      this.lessons.find({ teacherId: req.user!._id }).sort('-updatedAt').lean(),
      this.subjectOptions(),
      this.classes.find().lean(),
    ]);
    const labels = new Map(subjects.map((s) => [s.id, s.label]));
    const live = new Set(classes.map((c) => String(c.liveLessonId)));
    res.render('teacher', { title: 'My lessons', lessons, labels, live });
  }

  @Get('lessons/new')
  async newForm(@Res() res: Response) {
    res.render('lesson-form', { title: 'New lesson', lesson: null, subjects: await this.subjectOptions() });
  }

  @Post('lessons')
  async create(@Body() body: any, @Req() req: AppRequest, @Res() res: Response) {
    await this.lessons.create({ ...(await this.fields(body)), teacherId: req.user!._id });
    res.redirect('/teacher');
  }

  @Get('lessons/:id/edit')
  async editForm(@Param('id') id: string, @Req() req: AppRequest, @Res() res: Response) {
    const lesson = await this.owned(id, req);
    res.render('lesson-form', { title: 'Edit lesson', lesson, subjects: await this.subjectOptions() });
  }

  @Post('lessons/:id')
  async update(@Param('id') id: string, @Body() body: any, @Req() req: AppRequest, @Res() res: Response) {
    const lesson = await this.owned(id, req);
    lesson.set(await this.fields(body));
    await lesson.save();
    // A lesson that was unpublished or moved must not stay on classroom screens.
    await this.classes.updateMany({ liveLessonId: lesson._id }, { liveLessonId: null });
    res.redirect('/teacher');
  }

  @Post('lessons/:id/delete')
  async remove(@Param('id') id: string, @Req() req: AppRequest, @Res() res: Response) {
    const lesson = await this.owned(id, req);
    await this.classes.updateMany({ liveLessonId: lesson._id }, { liveLessonId: null });
    await lesson.deleteOne();
    res.redirect('/teacher');
  }

  @Post('lessons/:id/live')
  async goLive(@Param('id') id: string, @Req() req: AppRequest, @Res() res: Response) {
    const lesson = await this.owned(id, req);
    if (!lesson.published) throw new BadRequestException('Publish the lesson before going live.');
    const subject = await this.subjects.findById(lesson.subjectId);
    await this.classes.updateOne({ _id: subject?.classId }, { liveLessonId: lesson._id });
    res.redirect('/teacher');
  }

  @Post('lessons/:id/stop')
  async stopLive(@Param('id') id: string, @Req() req: AppRequest, @Res() res: Response) {
    const lesson = await this.owned(id, req);
    await this.classes.updateMany({ liveLessonId: lesson._id }, { liveLessonId: null });
    res.redirect('/teacher');
  }

  @Get('library')
  async library(@Res() res: Response) {
    const [lessons, subjects] = await Promise.all([
      this.lessons.find({ published: true }).sort('title').lean(),
      this.subjectOptions(),
    ]);
    const labels = new Map(subjects.map((s) => [s.id, s.label]));
    res.render('library', { title: 'Resource library', lessons, subjects, labels });
  }

  @Post('library/:id/copy')
  async copy(@Param('id') id: string, @Body() body: any, @Req() req: AppRequest, @Res() res: Response) {
    const source = await this.lessons.findOne({ _id: id, published: true }).lean();
    const subject = await this.subjects.findById(text(body?.subjectId, 'Subject'));
    if (!source || !subject) throw new NotFoundException('Lesson or subject not found.');
    await this.lessons.create({
      title: source.title,
      description: source.description,
      links: source.links,
      subjectId: subject._id,
      teacherId: req.user!._id,
      published: false,
    });
    res.redirect('/teacher');
  }
}
