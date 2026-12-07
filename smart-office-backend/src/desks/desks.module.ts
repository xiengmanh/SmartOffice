import { Body, Controller, Get, Injectable, Module, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { InjectRepository, TypeOrmModule } from '@nestjs/typeorm';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches } from 'class-validator';
import { Repository } from 'typeorm';
import { Desk } from './desk.entity';
import { Role, Roles } from '../common/roles';
import { AppHttpException } from '../common/http-exception.filter';

class CreateDeskDto {
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9_-]{1,49}$/)
  deskCode: string;

  @IsIn(['FREE', 'OCCUPIED'])
  @IsOptional()
  status?: string;
}
class UpdateDeskStatusDto {
  @IsIn(['FREE', 'OCCUPIED'])
  status: string;
}

@Injectable()
export class DesksService {
  constructor(@InjectRepository(Desk) private readonly desks: Repository<Desk>) {}
  findAll() {
    return this.desks.find({ order: { id: 'ASC' } });
  }
  async create(dto: CreateDeskDto) {
    try {
      return await this.desks.save(this.desks.create(dto));
    } catch (error: any) {
      if ((error?.code ?? error?.driverError?.code) === '23505') throw new AppHttpException(409, 'Mã bàn đã tồn tại.', 'DESK_CODE_TAKEN');
      throw error;
    }
  }
  async updateStatus(id: number, status: string) {
    const desk = await this.desks.findOneBy({ id });
    if (!desk) throw new AppHttpException(404, 'Không tìm thấy bàn.', 'NOT_FOUND');
    desk.status = status;
    return this.desks.save(desk);
  }
}

// Bàn làm việc không thuộc phạm vi sản phẩm hiện tại; giữ endpoint cũ nhưng ghi chỉ ADMIN.
@ApiTags('Desks')
@ApiBearerAuth()
@Controller('desks')
export class DesksController {
  constructor(private readonly desks: DesksService) {}

  @Get()
  list() {
    return this.desks.findAll();
  }

  @Roles(Role.ADMIN)
  @Post()
  create(@Body() dto: CreateDeskDto) {
    return this.desks.create(dto);
  }

  @Roles(Role.ADMIN)
  @Patch(':id/status')
  updateStatus(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateDeskStatusDto) {
    return this.desks.updateStatus(id, dto.status);
  }
}

@Module({
  imports: [TypeOrmModule.forFeature([Desk])],
  controllers: [DesksController],
  providers: [DesksService],
})
export class DesksModule {}
