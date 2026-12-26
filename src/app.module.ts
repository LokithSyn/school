import { Logger, MiddlewareConsumer, Module, NestModule, OnModuleInit } from '@nestjs/common';
import { InjectModel, MongooseModule } from '@nestjs/mongoose';
import * as bcrypt from 'bcryptjs';
import { Connection, Model } from 'mongoose';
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
        // Don't hold up server start on the database: Vercel abandons a function that
        // is slow to listen, which hides the real connection error.
        return {
          uri: process.env.MONGODB_URI,
          lazyConnection: true,
          serverSelectionTimeoutMS: 8000,
          connectionFactory: (connection: Connection) => {
            const log = new Logger('Database');
            connection.on('error', (error) => log.error(error.message));
            // Mongoose does not retry a failed first connection by itself, which would
            // leave a warm instance broken after the database becomes reachable.
            const retry = (error: Error) => {
              log.error(`${error.name}: ${error.message}`);
              setTimeout(() => {
                connection.openUri(process.env.MONGODB_URI!, { serverSelectionTimeoutMS: 8000 }).catch(retry);
              }, 3000);
            };
            connection.asPromise().catch(retry);
            return connection;
          },
        };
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

  onModuleInit() {
    // Deliberately not awaited, for the same reason as above.
    this.createFirstAdmin().catch((error) => new Logger('Setup').error(error.message));
  }

  private async createFirstAdmin() {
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
