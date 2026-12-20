import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Module,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { Public } from '../auth/auth.decorators';
import {
  ContactMessageDto,
  CreateContactDto,
  ListMessagesQuery,
  MessagePageDto,
} from './contact.dto';
import { ContactService } from './contact.service';
import { TelegramService } from './telegram.service';

@ApiTags('contact')
@Controller()
class ContactController {
  constructor(private readonly contact: ContactService) {}

  @Public()
  @Throttle({ default: { ttl: 60 * 60 * 1000, limit: 5 } })
  @Post('contact')
  @HttpCode(202)
  @ApiOperation({ summary: 'Send a message from the contact form' })
  submit(@Body() dto: CreateContactDto) {
    return this.contact.submit(dto);
  }

  @ApiBearerAuth()
  @ApiOkResponse({ type: MessagePageDto })
  @Get('admin/messages')
  list(@Query() query: ListMessagesQuery) {
    return this.contact.list(query);
  }

  @ApiBearerAuth()
  @Get('admin/messages/unread-count')
  @ApiOperation({ summary: 'How many messages have not been opened yet' })
  unreadCount() {
    return this.contact.unreadCount();
  }

  @ApiBearerAuth()
  @ApiOkResponse({ type: ContactMessageDto })
  @Post('admin/messages/:id/read')
  @HttpCode(200)
  markRead(@Param('id', ParseUUIDPipe) id: string) {
    return this.contact.markRead(id);
  }

  @ApiBearerAuth()
  @Delete('admin/messages/:id')
  @HttpCode(204)
  remove(@Param('id', ParseUUIDPipe) id: string) {
    return this.contact.remove(id);
  }
}

@Module({
  controllers: [ContactController],
  providers: [ContactService, TelegramService],
})
export class ContactModule {}
