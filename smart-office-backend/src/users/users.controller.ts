import { Body, Controller, Delete, Get, HttpCode, Param, ParseIntPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { UsersService, UserView } from './users.service';
import { CreateUserDto, SetLockedDto, UpdateUserDto } from './dto/user.dto';
import { AuthUser, Role, Roles } from '../common/roles';
import { CurrentUser } from '../common/current-user';

@ApiTags('Users (Admin)')
@ApiBearerAuth()
@Roles(Role.ADMIN)
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  list(): Promise<UserView[]> {
    return this.users.list();
  }

  @Get(':id')
  get(@Param('id', ParseIntPipe) id: number): Promise<UserView> {
    return this.users.get(id);
  }

  @Post()
  create(@Body() dto: CreateUserDto): Promise<UserView> {
    return this.users.create(dto);
  }

  @Patch(':id')
  update(@Param('id', ParseIntPipe) id: number, @Body() dto: UpdateUserDto, @CurrentUser() actor: AuthUser): Promise<UserView> {
    return this.users.update(id, dto, actor);
  }

  @Patch(':id/lock')
  setLocked(@Param('id', ParseIntPipe) id: number, @Body() dto: SetLockedDto, @CurrentUser() actor: AuthUser): Promise<UserView> {
    return this.users.setLocked(id, dto.locked, actor);
  }

  @Delete(':id')
  @HttpCode(200)
  remove(@Param('id', ParseIntPipe) id: number, @CurrentUser() actor: AuthUser): Promise<{ id: number }> {
    return this.users.remove(id, actor);
  }
}
