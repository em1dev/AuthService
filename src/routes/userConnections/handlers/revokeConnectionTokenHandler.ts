import { Service } from '../../../../prisma/client/enums';
import { googleApi } from '../../../api/googleApi';
import { TwitchApi } from '../../../api/twitchApi';
import { decrypt, encrypt } from '../../../encryption';
import { HandlerApiResult } from '../../../HandlerApiResult';
import { logger } from '../../../logger';
import { db } from '../../../repository/prismaDb';
import { TokenRefreshService } from '../../../tokenRefreshService';

export const revokeConnectionTokenHandler = async (
  userId: number, appId: string, serviceType: Service
): Promise<HandlerApiResult<null>> =>
{
  const user = db.user.findUnique({
    where: {
      id: userId,
      appId
    }
  });

  if (!user)
    return HandlerApiResult.Error(404, `User ${userId} not found`);

  const connection = await db.connection.findFirst({
    where: {
      fkUserId: userId,
      service: {
        type: serviceType
      }
    },
    include: {
      service: true
    }
  });

  if (!connection)
    return HandlerApiResult.Error(404, `Connection ${serviceType} for user ${userId} not found`);

  const service = connection.service;

  const refreshToken = decrypt(connection.refreshToken);
  const token = decrypt(connection.token);
  const clientId = decrypt(service.clientId);
  const clientSecret = decrypt(service.clientSecret);

  if (serviceType == Service.youtube)
  {
    const okResp = await googleApi.revokeToken(token);
    if (!okResp)
      logger.info('Error revoking youtube token');

    // refresh token is invalid after revoking token so we must delete connection
    await db.connection.delete({ where: { id: connection.id } });
    return HandlerApiResult.Success(200, null);
  }

  if (serviceType == Service.twitch)
  {
    const resp = await TwitchApi.revokeToken(token, clientId);
    if (resp.error)
      logger.info(resp.error, 'Error revoking token');

    const refreshResult = await TokenRefreshService.getRefreshToken(clientId, clientSecret, serviceType, refreshToken);

    if (!refreshResult) {
      logger.error(`Failed refreshing token for user ${userId} with connection ${serviceType} for app ${appId}`);
      await db.connection.delete({ where: { id: connection.id } });
      return HandlerApiResult.Error(400, 'Token revoked but unable to refresh new token');
    }

    await db.connection.update({
      where: {
        id: connection.id
      },
      data: {
        token: encrypt(refreshResult.token),
        refreshToken: encrypt(refreshResult.refreshToken),
        expiresAt: new Date(refreshResult.expiresAt)
      }
    });

    return HandlerApiResult.Success(200, null);
  }

  return HandlerApiResult.Error(400, 'Not implemented');
};
