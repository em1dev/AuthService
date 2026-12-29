import { Service } from '../../../../../prisma/client/enums';
import { decrypt, encrypt } from '../../../../encryption';
import { HandlerApiResult } from '../../../../HandlerApiResult';
import { db } from '../../../../repository/prismaDb';
import { TokenRefreshService } from '../../../../tokenRefreshService';
import { handleTiktokToken } from './handleTiktokToken';
import { handleTwitchToken } from './handleTwitchToken';
import { handleYoutubeToken } from './handleYoutubeToken';
import { ConnectionTokenResult } from './types';


export const connectAccountHandler = async (
  code: string,
  appId: string,
  userId: number,
  serviceType: Service,
  redirectUrl: string
): Promise<HandlerApiResult<null>> => {

  const user = await db.user.findUnique({ where: { id: userId, appId } });
  if (!user)
    return HandlerApiResult.Error(404, `User ${userId} could not be found`);

  const existingConnection = await db.connection.findFirst({
    where: {
      fkUserId: userId,
      service: {
        appId: appId,
        type: serviceType
      }
    },
  });

  if (existingConnection)
    return HandlerApiResult.Error(409, `User ${userId} has an existing connection for ${serviceType}`);

  const service = await db.externalService.findFirst({
    where: {
      type: serviceType,
      appId
    }
  });
  if (!service)
    return HandlerApiResult.Error(400, `Service ${serviceType} not supported for ${appId}`);

  const clientId = decrypt(service.clientId);
  const clientSecret = decrypt(service.clientSecret);

  const tokenResponse = await getTokenFromServiceHandler(code, service.type, clientId, clientSecret, redirectUrl);
  if (!tokenResponse)
    return HandlerApiResult.Error(500, 'Unable to get token');

  const encryptedToken = encrypt(tokenResponse.token);
  const encryptedRefreshToken = encrypt(tokenResponse.refreshToken);

  const expiresAt = TokenRefreshService.calculateExpiryDate(tokenResponse.expiresIn);

  await db.connection.create({
    data: {
      fkUserId: userId,
      fkServiceId: service.id,
      displayName: tokenResponse.displayName,
      expiresAt: new Date(expiresAt),
      profileImageUrl: tokenResponse.profileImageUrl,
      userId: tokenResponse.userId,
      refreshToken: encryptedRefreshToken,
      token: encryptedToken
    }
  });

  return HandlerApiResult.Success(201, null);
};

const getTokenFromServiceHandler = async (
  code: string, type: Service, clientId: string, clientSecret: string, redirectUrl: string
): Promise<ConnectionTokenResult | undefined> => {
  switch (type){
  case Service.tiktok:
    return await handleTiktokToken(code, clientId, clientSecret, redirectUrl);
  case Service.twitch:
    return await handleTwitchToken(code, clientId, clientSecret, redirectUrl);
  case Service.youtube:
    return await handleYoutubeToken(code, clientId, clientSecret, redirectUrl);
  }
};
