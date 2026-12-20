import { Body, Controller, Delete, Get, HttpCode, Module, Param, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { PublishStatus } from '@prisma/client';
import { Public } from '../auth/auth.decorators';
import { PublicCache } from '../common/cache';
import { LangQuery } from '../common/i18n';
import { ListProjectsQuery, ProjectDto } from './projects.dto';
import { ProjectsService } from './projects.service';

@ApiTags('projects')
@Controller()
class ProjectsController {
  constructor(private readonly projects: ProjectsService) {}

  @Public()
  @PublicCache()
  @Get('projects')
  list(@Query() query: ListProjectsQuery) {
    return this.projects.list(query);
  }

  @Public()
  @PublicCache()
  @Get('projects/:slug')
  getBySlug(@Param('slug') slug: string, @Query() query: LangQuery) {
    return this.projects.getBySlug(slug, query.lang);
  }

  @ApiBearerAuth()
  @Get('admin/projects')
  listForAdmin() {
    return this.projects.listForAdmin();
  }

  @ApiBearerAuth()
  @Post('admin/projects')
  create(@Body() dto: ProjectDto) {
    return this.projects.create(dto);
  }

  @ApiBearerAuth()
  @Put('admin/projects/:id')
  replace(@Param('id') id: string, @Body() dto: ProjectDto) {
    return this.projects.replace(id, dto);
  }

  @ApiBearerAuth()
  @Post('admin/projects/:id/publish')
  @HttpCode(200)
  publish(@Param('id') id: string) {
    return this.projects.setStatus(id, PublishStatus.PUBLISHED);
  }

  @ApiBearerAuth()
  @Post('admin/projects/:id/unpublish')
  @HttpCode(200)
  unpublish(@Param('id') id: string) {
    return this.projects.setStatus(id, PublishStatus.DRAFT);
  }

  @ApiBearerAuth()
  @Delete('admin/projects/:id')
  @HttpCode(204)
  remove(@Param('id') id: string) {
    return this.projects.remove(id);
  }
}

@Module({
  controllers: [ProjectsController],
  providers: [ProjectsService],
})
export class ProjectsModule {}
