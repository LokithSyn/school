import { Logger, MiddlewareConsumer, Module, NestModule, OnModuleInit } from '@nestjs/common';
import { InjectModel, MongooseModule } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { Model } from 'mongoose';
import { AdminController } from './admin.controller';
import { SessionMiddleware } from './auth';
import { AuthController } from './auth.controller';
import { PublicController } from './public.controller';
import { User, models } from './schemas';
import { TeacherController } from './teacher.controller';

@Module({
  imports: [
    MongooseModule.forRootAsync({
      useFactory: () => {
        if (!process.env.MONGODB_URI) throw new Error('MONGODB_URI is not set (see .env.example)');
        return { uri: process.env.MONGODB_URI };
      },
    }),
    MongooseModule.forFeature(models),
  ],
  controllers: [PublicController, AuthController, AdminController, TeacherController],
})
export class AppModule implements NestModule, OnModuleInit {
  constructor(@InjectModel(User.name) private users: Model<User>) {}

  configure(consumer: MiddlewareConsumer) {
    consumer.apply(SessionMiddleware).forRoutes('{*path}');
  }

  async onModuleInit() {
    const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
    const password = process.env.ADMIN_PASSWORD;
    if (!email || !password || (await this.users.exists({ role: 'admin' }))) return;
    if (password.length < 8) throw new Error('ADMIN_PASSWORD must be at least 8 characters');
    await this.users.create({
      name: 'Administrator', email, passwordHash: await bcrypt.hash(password, 10), role: 'admin',
    });
    new Logger('Setup').log('Created the first administrator account');
  }
}
