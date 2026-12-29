import { decrypt } from '../../../encryption';
import { HandlerApiResult } from '../../../HandlerApiResult';
import { db } from '../../../repository/prismaDb';

interface ConnectionWithUserData {
  profileImageUrl: string
  displayName: string,
  userId: string,
  type: string,
  token: string,
  refreshToken: string,
  expiresInMs: number
}

export const userConnectionsHandler = async (appId: string, userId: number)
  : Promise<HandlerApiResult<ConnectionWithUserData[]>> => {

  const user = await db.user.findUnique({
    where: {
      id: userId,
      appId: appId
    },
  });
  if (!user)
    return HandlerApiResult.Error(404, `User ${userId} not found`);

  const connections = await db.connection.findMany({
    where: {
      fkUserId: userId,
      user: {
        appId
      }
    },
    include: {
      service: true
    }
  });

  const connectionsWithUserData: Array<ConnectionWithUserData> = connections.map((c) => ({
    displayName: c.displayName,
    profileImageUrl: c.profileImageUrl,
    refreshToken: decrypt(c.refreshToken),
    token: decrypt(c.token),
    userId: c.userId,
    type: c.service.type,
    expiresInMs: c.expiresAt.getTime() - Date.now()
  }));

  return HandlerApiResult.Success(200, connectionsWithUserData);
};
