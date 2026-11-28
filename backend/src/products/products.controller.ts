import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { ApiBearerAuth, ApiConsumes, ApiQuery, ApiTags } from '@nestjs/swagger';
import { PERMISSIONS } from '../auth/permissions';
import { Ctx, CurrentUser, RequirePermissions, type AuthUser, type RequestContext } from '../common/auth-user';
import { ImageUpload, requireFile } from '../common/uploads';
import { ProductDto, ProductImageUpdateDto, ProductQuery } from './catalog.dto';
import { ProductsService } from './products.service';

const P = PERMISSIONS;

@ApiTags('products')
@ApiBearerAuth()
@Controller('products')
export class ProductsController {
  constructor(private readonly products: ProductsService) {}

  @Get()
  @RequirePermissions(P.PRODUCTS_VIEW)
  list(@CurrentUser() user: AuthUser, @Query() q: ProductQuery) {
    return this.products.list(user, q);
  }

  @Get('lookup')
  @RequirePermissions(P.PRODUCTS_VIEW)
  @ApiQuery({ name: 'code', description: 'EAN, SKU, internal code, variant code or serial number' })
  lookup(@CurrentUser() user: AuthUser, @Query('code') code = '') {
    return this.products.lookup(user, String(code).slice(0, 100));
  }

  @Get('compare')
  @RequirePermissions(P.PRODUCTS_VIEW)
  @ApiQuery({ name: 'ids', description: 'Comma separated product ids (2-4)' })
  compare(@CurrentUser() user: AuthUser, @Query('ids') ids = '') {
    const list = String(ids)
      .split(',')
      .map((s) => s.trim())
      .filter((s) => /^[0-9a-f-]{36}$/i.test(s));
    return this.products.compare(user, list);
  }

  @Get(':id')
  @RequirePermissions(P.PRODUCTS_VIEW)
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.products.get(user, id);
  }

  @Post()
  @RequirePermissions(P.PRODUCTS_CREATE)
  create(@Ctx() ctx: RequestContext, @Body() dto: ProductDto) {
    return this.products.create(ctx, dto);
  }

  @Patch(':id')
  @RequirePermissions(P.PRODUCTS_UPDATE)
  update(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string, @Body() dto: ProductDto) {
    return this.products.update(ctx, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @RequirePermissions(P.PRODUCTS_DELETE)
  remove(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string) {
    return this.products.remove(ctx, id);
  }

  @Post(':id/images')
  @RequirePermissions(P.PRODUCTS_UPDATE)
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(ImageUpload('products'))
  addImage(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string, @UploadedFile() file?: Express.Multer.File) {
    return this.products.addImage(ctx, id, requireFile(file));
  }

  @Patch(':id/images/:imageId')
  @RequirePermissions(P.PRODUCTS_UPDATE)
  updateImage(
    @Ctx() ctx: RequestContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('imageId', ParseUUIDPipe) imageId: string,
    @Body() dto: ProductImageUpdateDto,
  ) {
    return this.products.updateImage(ctx, id, imageId, dto);
  }

  @Delete(':id/images/:imageId')
  @HttpCode(204)
  @RequirePermissions(P.PRODUCTS_UPDATE)
  removeImage(@Ctx() ctx: RequestContext, @Param('id', ParseUUIDPipe) id: string, @Param('imageId', ParseUUIDPipe) imageId: string) {
    return this.products.removeImage(ctx, id, imageId);
  }
}
