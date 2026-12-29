import { decrypt, encrypt } from '../../../../encryption';
import { TokenUser } from '../../../../types';
import { createToken } from '../../../../jwtService';
import { TokenRefreshService } from '../../../../tokenRefreshService';
import { HandlerApiResult } from '../../../../HandlerApiResult';
import { logger } from '../../../../logger';
import { Service } from '../../../../../prisma/client/enums';
import { db } from '../../../../repository/prismaDb';
import { ProviderAuthResult } from './types';
import { handleTwitchAuth } from './handleTwitchAuth';
import { handleTikTokAuth } from './handleTikTokAuth';


const allowedLoginProviders: Array<Service> = [
  Service.tiktok,
  Service.twitch
];

const getAppServiceDecrypted = async (appId: string, serviceType: Service) => {
  if (!allowedLoginProviders.includes(serviceType)) return;

  const service = await db.externalService.findFirst({
    where: {
      appId,
      type: serviceType
    }
  });

  if (!service) return;
  return {
    ...service,
    clientId: decrypt(service.clientId),
    clientSecret: decrypt(service.clientSecret)
  };
};

const getOrCreateUser = async (appId: string, appServiceId: number, serviceType: Service, authResult: ProviderAuthResult) => {
  const userFromDb = await db.user.findFirst({
    where: {
      appId,
      loginIdentities: {
        some: {
          userId: authResult.userId,
          service: {
            appId,
            type: serviceType,
          }
        }
      }
    }
  });

  if (userFromDb) return userFromDb;

  logger.info('new user authenticated. creating user');

  const user = await db.user.create({
    data: {
      appId,
      loginIdentities: {
        create: {
          userLogin: authResult.login,
          userId: authResult.userId,
          fkServiceId: appServiceId,
          displayName: authResult.displayName,
          profileImageUrl: authResult.profileImageUrl
        }
      }
    }
  });

  return user;
};

const upsertConnection = async (userId: number, authResult: ProviderAuthResult, serviceId: number) => {
  logger.info(`upserting user connection ${userId}`);

  const encryptedToken = encrypt(authResult.accessToken);
  const encryptedRefreshToken = encrypt(authResult.refreshToken);

  const expiresAt = TokenRefreshService.calculateExpiryDate(authResult.expiresIn);

  const existingConnection = await db.connection.findFirst({
    where: {
      fkUserId: userId,
      fkServiceId: serviceId
    }
  });

  if (existingConnection) {
    await db.connection.update({
      where: {
        id: existingConnection.id,
      },
      data: {
        expiresAt: new Date(expiresAt),
        token: encryptedToken,
        refreshToken: encryptedRefreshToken,
      }
    });
  } else {
    await db.connection.create({
      data: {
        expiresAt: new Date(expiresAt),
        token: encryptedToken,
        refreshToken: encryptedRefreshToken,
        userId: authResult.userId,
        fkUserId: userId,
        fkServiceId: serviceId,
        displayName: authResult.displayName,
        profileImageUrl: authResult.profileImageUrl
      }
    });
  }
};

export const authenticationHandler = async (
  code: string,
  appId: string,
  serviceType: Service,
  redirectUrl: string,
  shouldUpsertConnection: boolean = false
):Promise<HandlerApiResult<{token: string}>> => {
  let result: ProviderAuthResult | null = null;

  const service = await getAppServiceDecrypted(appId, serviceType);
  if (!service)
    return HandlerApiResult.Error(400, `Login provider ${serviceType} not supported on this app`);

  switch(serviceType) {
  case Service.twitch:
    result = await handleTwitchAuth(code, service.clientId, service.clientSecret, redirectUrl);
    break;
  case Service.tiktok:
    result = await handleTikTokAuth(code, service.clientId, service.clientSecret, redirectUrl);
    break;
  }

  if (result == null)
    return HandlerApiResult.Error(403, 'Unable to aunthenticate with provider');

  const userFromDb = await getOrCreateUser(appId, service.id, serviceType, result);

  if (shouldUpsertConnection)
  {
    await upsertConnection(userFromDb.id, result, service.id);
  }

  const userResult: TokenUser = {
    app: appId,
    id: userFromDb.id,
    provider: {
      userId: result.userId,
      displayName: result.displayName,
      profileImageUrl: result.profileImageUrl,
      type: serviceType,
      userLogin: result.login
    }
  };

  const token = await createToken(userResult, service.type);
  return HandlerApiResult.Success(200, { token });
};
