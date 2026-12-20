import {
  Controller,
  Get,
  Injectable,
  Logger,
  Module,
  NotFoundException,
  OnModuleDestroy,
  OnModuleInit,
  Param,
  PayloadTooLargeException,
  Post,
  Res,
  UnprocessableEntityException,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { SkipThrottle, Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { Public } from '../auth/auth.decorators';
import { PrismaService } from '../prisma/prisma.service';
import { sweepUnreferencedUploads } from './upload-refs';

export const MAX_UPLOAD_BYTES = 4 * 1024 * 1024;
const SWEEP_EVERY_MS = 6 * 60 * 60 * 1000;
// An upload is saved with its record a few minutes after it is chosen; a day is plenty.
const ORPHAN_AFTER_MS = 24 * 60 * 60 * 1000;

interface IncomingFile {
  buffer: Buffer;
  size: number;
}

/**
 * The type is read from the file's first bytes, never from what the browser claims.
 * Images and PDF (résumé, certificates) only. SVG is left out on purpose: it can carry
 * scripts that would run on the site's own address.
 */
function sniffFile(bytes: Buffer): string | null {
  if (bytes.length < 12) return null;
  if (bytes.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return 'image/png';
  }
  if (bytes.subarray(0, 4).toString('latin1') === 'GIF8') return 'image/gif';
  if (
    bytes.subarray(0, 4).toString('latin1') === 'RIFF' &&
    bytes.subarray(8, 12).toString('latin1') === 'WEBP'
  ) {
    return 'image/webp';
  }
  return null;
}

@Injectable()
export class UploadsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(UploadsService.name);
  private timer?: NodeJS.Timeout;

  constructor(private readonly prisma: PrismaService) {}

  onModuleInit(): void {
    this.timer = setInterval(() => void this.sweep(), SWEEP_EVERY_MS);
    this.timer.unref();
  }

  onModuleDestroy(): void {
    clearInterval(this.timer);
  }

  /**
   * Removes files that were uploaded but never saved with a record, or whose record
   * moved on while the release in the record's own service failed.
   */
  async sweep(): Promise<number> {
    try {
      const removed = await sweepUnreferencedUploads(
        this.prisma,
        new Date(Date.now() - ORPHAN_AFTER_MS),
      );
      if (removed > 0) this.logger.log({ removed }, 'Unreferenced uploads removed');
      return removed;
    } catch (err) {
      this.logger.error({ err }, 'Upload sweep failed');
      return 0;
    }
  }

  /** Images live in the database, so they survive redeploys and need no file storage. */
  async store(file: IncomingFile | undefined) {
    if (!file) throw new UnprocessableEntityException('file is required');
    if (file.size > MAX_UPLOAD_BYTES) throw new PayloadTooLargeException();

    const mime = sniffFile(file.buffer);
    if (!mime) {
      throw new UnprocessableEntityException('file must be a JPEG, PNG, WebP or GIF image, or a PDF');
    }

    const saved = await this.prisma.upload.create({
      data: { mime, size: file.size, data: file.buffer },
      select: { id: true, mime: true, size: true },
    });
    return saved;
  }

  async read(id: string) {
    const upload = await this.prisma.upload.findUnique({ where: { id } });
    if (!upload) throw new NotFoundException();
    return upload;
  }
}

@ApiTags('uploads')
@Controller()
class UploadsController {
  constructor(private readonly uploads: UploadsService) {}

  @ApiBearerAuth()
  @Throttle({ default: { ttl: 60_000, limit: 20 } })
  @Post('admin/uploads')
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } }))
  upload(@UploadedFile() file: IncomingFile | undefined) {
    return this.uploads.store(file);
  }

  @Public()
  // The web app fetches every image through its own server, so all visitors share one
  // client address here; the global limit would soon answer 429 for plain images.
  @SkipThrottle()
  @Get('uploads/:id')
  async read(@Param('id') id: string, @Res() res: Response): Promise<void> {
    const upload = await this.uploads.read(id);
    res
      .status(200)
      .set({
        'Content-Type': upload.mime,
        'Content-Length': String(upload.size),
        // An image never changes once stored, so it can be cached for good. A PDF (a resume)
        // is the kind of file that gets replaced, so caches let it go after an hour.
        'Cache-Control':
          upload.mime === 'application/pdf'
            ? 'public, max-age=3600'
            : 'public, max-age=31536000, immutable',
        // Opened in the browser's viewer rather than downloaded.
        'Content-Disposition': 'inline',
        // Opened directly, the file runs in an opaque origin with no scripts, forms or
        // popups, so a crafted upload cannot act with the API's origin.
        'Content-Security-Policy': 'sandbox',
        // Shown by the web app from another origin.
        'Cross-Origin-Resource-Policy': 'cross-origin',
      })
      .end(upload.data);
  }
}

@Module({
  controllers: [UploadsController],
  providers: [UploadsService],
  exports: [UploadsService],
})
export class UploadsModule {}
