import { Body, Controller, Get, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/auth.decorators';
import { PublicCache } from '../common/cache';
import { LangQuery } from '../common/i18n';
import { UpsertProfileDto } from './profile.dto';
import { ProfileService } from './profile.service';

@ApiTags('profile')
@Controller()
export class ProfileController {
  constructor(private readonly profile: ProfileService) {}

  @Public()
  @PublicCache()
  @Get('profile')
  @ApiOperation({ summary: 'Profile card in one language (falls back to uz)' })
  getCard(@Query() query: LangQuery) {
    return this.profile.getCard(query.lang);
  }

  @ApiBearerAuth()
  @Get('admin/profile')
  @ApiOperation({ summary: 'Profile with every translation' })
  getForAdmin() {
    return this.profile.getForAdmin();
  }

  @ApiBearerAuth()
  @Put('admin/profile')
  @ApiOperation({ summary: 'Replace the profile, all languages in one request' })
  upsert(@Body() dto: UpsertProfileDto) {
    return this.profile.upsert(dto);
  }
}
