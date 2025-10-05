import * as bcrypt from 'bcrypt';
import { JwtService } from '@nestjs/jwt';
import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { randomBytes } from 'crypto';
import { UsersService } from 'src/users/users.service';
import { RegisterDto } from 'src/users/dto/register.dto';
import { LoginDto } from 'src/users/dto/login.dto';
import { MailService } from 'src/utils/mail.service';
import { GoogleUser } from './google/google.strategy';
import { User } from 'src/users/entities/user.entity';

export interface UserResponse {
  id: string;
  email: string;
  role: string;
}

export interface AuthResponse {
  user: UserResponse;
  tokens: {
    accessToken: string;
    refreshToken: string;
  };
}

export interface JwtPayload {
  id: string;
  email: string;
  role: string;
}

@Injectable()
export class AuthService {
  constructor(
    private jwtService: JwtService,
    private usersService: UsersService,
    private mail: MailService,
  ) {}

  async comparePasswords(password: string, hash: string): Promise<boolean> {
    return bcrypt.compare(password, hash);
  }

  private signAccess(jwtPayload: JwtPayload) {
    return this.jwtService.sign(jwtPayload, {
      secret: process.env.JWT_SECRET,
      expiresIn: process.env.JWT_ACCESS_EXPIRES,
    });
  }
  private signRefresh(jwtPayload: JwtPayload) {
    return this.jwtService.sign(jwtPayload, {
      secret: process.env.JWT_REFRESH_SECRET,
      expiresIn: process.env.JWT_REFRESH_EXPIRES,
    });
  }

  async getTokens(
    user: UserResponse,
  ): Promise<{ accessToken: string; refreshToken: string }> {
    const payload: JwtPayload = {
      id: user.id,
      email: user.email,
      role: user.role,
    };
    const accessToken = this.signAccess(payload);
    const refreshToken = this.signRefresh(payload);
    return { accessToken, refreshToken };
  }

  async register(dto: RegisterDto): Promise<AuthResponse> {
    const existingUser = await this.usersService
      .findOneByEmail(dto.email)
      .catch(() => null);
    if (existingUser) throw new BadRequestException('User exists');
    const user = await this.usersService.create(dto);
    const tokens = await this.getTokens({
      id: user.id,
      email: user.email,
      role: user.role,
    });
    const hashedRt = await bcrypt.hash(tokens.refreshToken, 12);
    await this.usersService.setRefreshTokenHash(user.id, hashedRt);
    return { user, tokens };
  }

  async validateUser(
    email: string,
    password: string,
  ): Promise<UserResponse | null> {
    const user = await this.usersService.findOneByEmail(email);
    if (user && (await this.comparePasswords(password, user.passwordHash))) {
      return { id: user.id, email: user.email, role: user.role };
    }
    return null;
  }

  async login(dto: LoginDto): Promise<AuthResponse> {
    const user = await this.validateUser(dto.email, dto.password);
    if (!user) throw new UnauthorizedException('Invalid credentials');
    const tokens = await this.getTokens(user);
    const hashedRt = await bcrypt.hash(tokens.refreshToken, 12);
    await this.usersService.setRefreshTokenHash(user.id, hashedRt);
    return { user, tokens };
  }

  async oAuthLogin(userGoogle: GoogleUser) {
    if (!userGoogle) {
      throw new Error('User not found!!!');
    }
    let user : User | null = null;
    try {
      user = await this.usersService.findOneByEmail(userGoogle.email);
    } catch (ex) {
      user = null;
    }
    if (!user) {
      const userDto = new RegisterDto();
      userDto.email = userGoogle.email;
      userDto.password = Math.random().toString(36);

      user = await this.usersService.create(userDto);
    }

    const tokens = await this.getTokens(user);
    const hashedRt = await bcrypt.hash(tokens.refreshToken, 12);
    await this.usersService.setRefreshTokenHash(user.id, hashedRt);
    return { user, tokens };
  }

  async refreshTokens(userId: string, refreshToken: string) {
    const user = await this.usersService.findOneById(userId);
    if (!user || !user.currentHashedRefreshToken)
      throw new UnauthorizedException();
    const valid = await bcrypt.compare(
      refreshToken,
      user.currentHashedRefreshToken,
    );
    if (!valid) throw new UnauthorizedException();

    const tokens = await this.getTokens(user);
    const newHashed = await bcrypt.hash(tokens.refreshToken, 12);
    await this.usersService.setRefreshTokenHash(user.id, newHashed);
    return tokens;
  }

  async logout(userId: string) {
    await this.usersService.setRefreshTokenHash(userId, null);
  }

  async requestPasswordReset(email: string, frontendBase: string) {
    const user = await this.usersService.findOneByEmail(email);
    if (!user) return;
    const token = randomBytes(32).toString('hex');
    const tokenHash = await bcrypt.hash(token, 12);
    const expires = new Date(Date.now() + 60 * 60 * 1000);
    await this.usersService.setPasswordResetToken(user.id, tokenHash, expires);
    const resetUrl = `${frontendBase}/reset/${token}?id=${user.id}`;
    await this.mail.sendPasswordResetEmail(user.email, resetUrl);
  }

  async resetPassword(userId: string, token: string, newPassword: string) {
    const user = await this.usersService.findOneById(userId);
    if (
      !user ||
      !user.passwordResetTokenHash ||
      !user.passwordResetTokenExpires
    ) {
      throw new BadRequestException('Invalid or expired token');
    }
    if (user.passwordResetTokenExpires < new Date())
      throw new BadRequestException('Token expired');
    const valid = await bcrypt.compare(token, user.passwordResetTokenHash);
    if (!valid) throw new BadRequestException('Invalid token');

    const salt = await bcrypt.genSalt(12);
    const passwordHash = await bcrypt.hash(newPassword, salt);
    await this.usersService.updatePassword(user.id, passwordHash);
    await this.usersService.clearPasswordReset(userId);
  }
}
