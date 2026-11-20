import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RequestUser } from '../common/request-user.type';
import { CreateEngineerChatMessageDto } from './dto/create-engineer-chat-message.dto';

@Injectable()
export class EngineerChatService {
  constructor(private readonly prisma: PrismaService) {}

  async findLatest() {
    const messages = await this.prisma.engineerChatMessage.findMany({
      take: 60,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        sender: {
          select: {
            id: true,
            fullName: true,
            email: true,
            role: { select: { name: true } },
            engineerProfile: { select: { photoUrl: true } },
          },
        },
      },
    });

    return messages.reverse();
  }

  async create(dto: CreateEngineerChatMessageDto, user: RequestUser) {
    const content = dto.content?.trim();
    if (!content) throw new BadRequestException('Tin nhắn không được để trống');

    return this.prisma.engineerChatMessage.create({
      data: { content, senderId: user.id },
      include: {
        sender: {
          select: {
            id: true,
            fullName: true,
            email: true,
            role: { select: { name: true } },
            engineerProfile: { select: { photoUrl: true } },
          },
        },
      },
    });
  }
}
