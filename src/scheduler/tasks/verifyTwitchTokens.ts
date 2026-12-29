import { Service } from '../../../prisma/client/enums';
import { TwitchApi } from '../../api/twitchApi';
import { hoursInSeconds } from '../../cache';
import { decrypt, encrypt } from '../../encryption';
import { logger } from '../../logger';
import { db } from '../../repository/prismaDb';
import { TokenRefreshService } from '../../tokenRefreshService';
import { Task } from './types';

// should run every hour
const verifyTwitchTokensAction = async () => {
  const twitchConnections = await db.connection.findMany({
    where: {
      service: {
        type: Service.twitch
      }
    },
    select: { id: true }
  });

  for (const connection of twitchConnections) {
    await handleConnection(connection.id);
  }
};

const oneHourInMilliseconds = hoursInSeconds(1) * 1000;

const handleConnection = async (connectionId: number) => {
  // re-fetch to make sure it still exists
  const connection = await db.connection
    .findUnique({
      where: { id: connectionId },
      include: { service: true }
    });

  if (!connection) return; // nothing to do

  const clientSecret = decrypt(connection.service.clientSecret);
  const clientId = decrypt(connection.service.clientId);
  const refreshToken = decrypt(connection.refreshToken);
  const token = decrypt(connection.token);

  // if its going to expire in the next hour then refresh it
  // twitch tokens last more than 1 hour so this should be fine
  // twitch recommends to verify it every hour so we will do both at the same time
  const willExpireInNextHour = (connection.expiresAt.getTime() - Date.now()) <= oneHourInMilliseconds;

  if (!willExpireInNextHour)
  {
    const result = await TwitchApi.verifyToken(token);

    if (result.error?.status == 401) {
      logger.info('Deleting expired twitch connection');
      await db.connection.delete({
        where: {
          id: connectionId,
          token: connection.token,
          refreshToken: connection.refreshToken
        }
      });
    }

    return;
  }

  const refreshResult = await TwitchApi.refreshToken(refreshToken, clientId, clientSecret);
  if (refreshResult.error) {
    logger.info('Deleting expired twitch connection');
    await db.connection.delete({
      where: {
        id: connectionId,
        token: connection.token,
        refreshToken: connection.refreshToken
      }
    });
    return;
  }

  const expiresAt = TokenRefreshService.calculateExpiryDate(refreshResult.success.expires_in);

  await db.connection.update({
    where: {
      id: connectionId
    },
    data: {
      refreshToken: encrypt(refreshResult.success.refresh_token),
      token: encrypt(refreshResult.success.access_token),
      expiresAt: new Date(expiresAt),
    }
  });
};

export const verifyTwitchTokenTask: Task = {
  interval: '0 * * * *',
  name: 'verify-twitch-tokens',
  action: verifyTwitchTokensAction
};
