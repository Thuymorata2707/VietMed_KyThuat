import {
  Body,
  Controller,
  Get,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Roles } from '../auth/decorators/roles.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { RequestUser } from '../common/request-user.type';
import { CreateEngineerChatMessageDto } from './dto/create-engineer-chat-message.dto';
import { EngineerChatService } from './engineer-chat.service';

@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'manager', 'engineer')
@Controller('engineer-chat/messages')
export class EngineerChatController {
  constructor(private readonly service: EngineerChatService) {}

  @Get()
  findLatest() {
    return this.service.findLatest();
  }

  @Post()
  create(
    @Body() dto: CreateEngineerChatMessageDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.service.create(dto, user);
  }
}
