import { Service } from '../../../prisma/client/enums';
import { decrypt, encrypt } from '../../encryption';
import { db } from '../../repository/prismaDb';
import { TokenRefreshService } from '../../tokenRefreshService';
import { Task } from './types';

const updateThresholdInSeconds = 1200; // 20 minutes before expiry
const interval= '*/5 * * * *'; // every 5 minutes

// youtube toke lasts around 1 hour or less
// twitch lasts around 4 hours

const refreshOtherTokensAction = async () => {
  const allNonTwitchConnections = await db.connection.findMany({
    where: {
      service: {
        type: {
          not: Service.twitch
        }
      }
    },
    select: { id: true }
  });

  for (const connection of allNonTwitchConnections)
  {
    await handleConnection(connection.id);
  }
};

const handleConnection = async (connectionId: number) => {
  const now = Date.now();
  const threshold = new Date(now + updateThresholdInSeconds);

  const connection = await db.connection.findUnique({
    where: {
      id: connectionId,
      service: {
        type: {
          not: Service.twitch
        }
      },
      expiresAt: {
        lte: threshold
      }
    },
    include: {
      service: true
    }
  });

  if (!connection) return; // nothing to do

  const refreshToken = decrypt(connection.refreshToken);
  const clientId = decrypt(connection.service.clientId);
  const clientSecret = decrypt(connection.service.clientSecret);

  const result = await TokenRefreshService.getRefreshToken(clientId, clientSecret, connection.service.type, refreshToken);
  if (!result)
  {
    // delete expired connections
    await db.connection.delete({
      where: {
        id: connection.id
      }
    });
    return;
  }

  await db.connection.update({
    where: { id: connection.id },
    data: {
      expiresAt: new Date(Date.now() + result.expiresIn),
      refreshToken: encrypt(result.refreshToken),
      token: encrypt(result.token)
    }
  });
};


export const refreshOtherTokensTask: Task = {
  action: refreshOtherTokensAction,
  name: 'refresh-other-tokens',
  interval
};
