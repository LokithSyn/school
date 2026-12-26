import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument, Types } from 'mongoose';

export type Role = 'admin' | 'teacher';

@Schema({ timestamps: true })
export class User {
  @Prop({ required: true, trim: true }) name: string;
  @Prop({ required: true, unique: true, lowercase: true, trim: true }) email: string;
  @Prop({ required: true }) passwordHash: string;
  @Prop({ required: true, type: String, enum: ['admin', 'teacher'] }) role: Role;
}

@Schema({ timestamps: true })
export class ClassRoom {
  @Prop({ required: true, unique: true, trim: true }) name: string;
  /** Lesson currently being broadcast to this class, if any. */
  @Prop({ type: Types.ObjectId, ref: 'Lesson', default: null }) liveLessonId: Types.ObjectId | null;
}

@Schema({ timestamps: true })
export class Subject {
  @Prop({ required: true, trim: true }) name: string;
  @Prop({ type: Types.ObjectId, ref: 'ClassRoom', required: true }) classId: Types.ObjectId;
}

@Schema({ _id: false })
export class Link {
  @Prop({ required: true }) title: string;
  @Prop({ required: true }) url: string;
}

@Schema({ timestamps: true })
export class Lesson {
  @Prop({ required: true, trim: true }) title: string;
  @Prop({ default: '' }) description: string;
  @Prop({ type: Types.ObjectId, ref: 'Subject', required: true }) subjectId: Types.ObjectId;
  @Prop({ type: Types.ObjectId, ref: 'User', required: true }) teacherId: Types.ObjectId;
  @Prop({ type: [SchemaFactory.createForClass(Link)], default: [] }) links: Link[];
  @Prop({ default: false }) published: boolean;
}

export type UserDoc = HydratedDocument<User>;

export const models = [
  { name: User.name, schema: SchemaFactory.createForClass(User) },
  { name: ClassRoom.name, schema: SchemaFactory.createForClass(ClassRoom) },
  { name: Subject.name, schema: SchemaFactory.createForClass(Subject) },
  { name: Lesson.name, schema: SchemaFactory.createForClass(Lesson) },
];
models[2].schema.index({ classId: 1, name: 1 }, { unique: true });
