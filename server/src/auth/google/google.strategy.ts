import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, VerifyCallback } from 'passport-google-oauth2';

export interface GoogleUser {
  email: string;
}

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
  constructor() {
    super({
      clientID: process.env.GOOGLE_CLIENT_ID ?? '',
      clientSecret: process.env.GOOGLE_CLIENT_SECRET ?? '',
      callbackURL: process.env.GOOGLE_CALLBACK_URL ?? '',
      scope: ['profile', 'email'],
    });
  }

  async validate(
    _accessToken: string,
    _refreshToken: string,
    profile: any,
    done: VerifyCallback,
  ) {
    const {
      emails,
      //  name,
      // id,
      // photos
    } = profile;

    const user = {
      email: emails[0].value as string,
      // name: `${name.givenName} ${name.familyName}`,
      // picture: photos[0].value,
      // provider: 'google',
      // providerId: id,
    } as GoogleUser;

    done(null, user);
  }
}
