import { BadRequestException } from '@nestjs/common';

export function assertRepairDescription(
  description: string | null | undefined,
  message = 'Problem description is required',
) {
  if (!description?.trim()) {
    throw new BadRequestException(message);
  }
}
