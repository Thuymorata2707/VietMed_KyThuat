import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { EngineerChatController } from './engineer-chat.controller';
import { EngineerChatService } from './engineer-chat.service';

@Module({
  imports: [PrismaModule],
  controllers: [EngineerChatController],
  providers: [EngineerChatService],
})
export class EngineerChatModule {}
