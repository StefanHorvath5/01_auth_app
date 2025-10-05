import {
  Body,
  Controller,
  Post,
  HttpCode,
  HttpStatus,
  Get,
  Res,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Response, Request } from 'express';
import { AuthService, JwtPayload } from './auth.service';
import { LoginDto } from 'src/users/dto/login.dto';
import { RegisterDto } from 'src/users/dto/register.dto';
import { JwtService } from '@nestjs/jwt/dist/jwt.service';
import { JwtAuthGuard } from './jwt/jwt.guard';
import { GoogleGuard } from './google/google.guard';
import { GoogleUser } from './google/google.strategy';

@Controller('api/auth')
export class AuthController {
  constructor(
    private authService: AuthService,
    private jwtService: JwtService,
  ) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() body: LoginDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    try {
      const { user, tokens } = await this.authService.login(body);
      res.cookie('refreshToken', tokens.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      return {
        success: true,
        accessToken: tokens.accessToken,
        user: { id: user.id, email: user.email, role: user.role },
      };
    } catch (err) {
      console.log(err?.message);
      return {
        success: false,
        message: 'Unable to log in',
      };
    }
  }

  @Get('google/callback')
  @HttpCode(HttpStatus.OK)
  @UseGuards(GoogleGuard)
  async googleAuthCallback(@Req() req: Request, @Res() res: Response) {
    try {
      console.log('google req ', req);
      console.log('google requser: ', req.user);
      const { user, tokens } = await this.authService.oAuthLogin(
        req.user as GoogleUser,
      );
      res.cookie('refreshToken', tokens.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      const frontend = process.env.FRONTEND_ORIGIN || 'http://localhost:3000';
      const redirectUrl = `${frontend}/auth/callback?ok=1&id=${encodeURIComponent(
        user.id,
      )}`;
      return res.redirect(redirectUrl);
    } catch (err) {
      const frontend = process.env.FRONTEND_ORIGIN || 'http://localhost:3000';
      const msg = encodeURIComponent(
        (err?.message ?? 'google_auth_failed') as string,
      );
      console.log(err?.message);
      return res.redirect(`${frontend}/auth/callback?ok=0&error=${msg}`);
    }
  }

  @Get('google')
  @UseGuards(GoogleGuard)
  async googleAuthInitiate() {
    return;
  }

  @HttpCode(HttpStatus.OK)
  @Post('register')
  async register(
    @Body() registerDto: RegisterDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { user, tokens } = await this.authService.register(registerDto);
    res.cookie('refreshToken', tokens.refreshToken, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });
    return {
      accessToken: tokens.accessToken,
      user: { id: user.id, email: user.email, role: user.role },
    };
  }

  @Post('refresh')
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const rt = req.cookies?.['refreshToken'];
    if (!rt) return { ok: false };
    try {
      const decoded: any = this.jwtService.verify(rt, {
        secret: process.env.JWT_REFRESH_SECRET as string,
      });
      const tokens = await this.authService.refreshTokens(decoded.id, rt);
      res.cookie('refreshToken', tokens.refreshToken, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        maxAge: 7 * 24 * 60 * 60 * 1000,
      });
      return { accessToken: tokens.accessToken };
    } catch (e) {
      return { ok: false };
    }
  }

  @Post('logout')
  @UseGuards(JwtAuthGuard)
  async logout(
    @Req() req: Request & { user: JwtPayload },
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.authService.logout(req.user.id);
    res.clearCookie('refreshToken');
    return { ok: true };
  }

  @UseGuards(JwtAuthGuard)
  @Get('profile')
  getProfile(@Req() req: Request & { user: JwtPayload }) {
    return req.user;
  }

  @Get('public')
  findAll() {
    return [{ hi: 'hi' }];
  }

  @Post('forgot')
  async forgot(@Body() body: { email: string }) {
    const base = process.env.FRONTEND_ORIGIN || 'http://localhost:3000';
    await this.authService.requestPasswordReset(body.email, base);
    return { ok: true };
  }

  @Post('reset')
  async reset(
    @Body() body: { userId: string; token: string; newPassword: string },
  ) {
    await this.authService.resetPassword(
      body.userId,
      body.token,
      body.newPassword,
    );
    return { ok: true };
  }
}
