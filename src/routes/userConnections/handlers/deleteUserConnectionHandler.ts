import { Service } from '../../../../prisma/client/enums';
import { googleApi } from '../../../api/googleApi';
import { TwitchApi } from '../../../api/twitchApi';
import { decrypt } from '../../../encryption';
import { HandlerApiResult } from '../../../HandlerApiResult';
import { logger } from '../../../logger';
import { db } from '../../../repository/prismaDb';

export const deleteUserConnectionHandler = async (
  userId: number, appId: string, serviceType: Service
) : Promise<HandlerApiResult<null>> => {

  const user = await db.user.findUnique({
    where: {
      id: userId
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
    }
  });

  if (!connection)
  {
    return HandlerApiResult.Success(200, null);
  }

  const service = await db.externalService.findFirst({
    where: {
      appId,
      type: serviceType
    }
  });

  if (!service)
    throw new Error('Missing connection on app when deleting connection');

  const clientId = decrypt(service.clientId);
  const token = decrypt(connection.token);

  switch (serviceType){
  case Service.twitch:
    await TwitchApi.revokeToken(token, clientId);
    break;
  case Service.youtube:
    await googleApi.revokeToken(token);
    break;
  case Service.tiktok:
    logger.info('No revoke api for tiktok');
  }

  await db.connection.delete({
    where: {
      id: connection.id
    }
  });

  return HandlerApiResult.Success(200, null);
};
