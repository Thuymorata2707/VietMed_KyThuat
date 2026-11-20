import { IsString, MaxLength } from 'class-validator';

export class CreateEngineerChatMessageDto {
  @IsString()
  @MaxLength(2000)
  content!: string;
}
