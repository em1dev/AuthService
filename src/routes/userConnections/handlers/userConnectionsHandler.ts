import { googleApi } from '../../../api/googleApi';
import { TikTokApi } from '../../../api/tiktokApi';
import { TwitchApi } from '../../../api/twitchApi';
import { decrypt } from '../../../encryption';
import { HandlerApiResult } from '../../../HandlerApiResult';
import { getAppService } from '../../../repository/appRepository';
import { DbUserConnection, getUserConnections } from '../../../repository/connectionRepository';
import { ConnectionType, ExternalServiceType } from '../../../repository/types';
import { getUser } from '../../../repository/userRepository';
import { logger } from '../../../logger';

interface ConnectionWithUserData {
  profileImageUrl: string
  displayName: string,
  userId: string,
  type: string,
  token: string,
  refreshToken: string,
  expiresInMs: number
}

const parseConnection = async (appId: string, connection: DbUserConnection) => {
  const appService = await getAppService(appId, ExternalServiceType[connection.type]);
  if (!appService){
    logger.error(`Missing app connection type ${connection.type} for app ${appId}`);
    return;
  }

  const clientId = decrypt(appService.clientId);

  switch (connection.type) {
  case ConnectionType.tiktok:
    return await getTiktokConnectionDetails(connection);
  case ConnectionType.twitch:
    return await getTwitchConnectionDetails(connection, clientId);
  case ConnectionType.youtube:
    return await getYoutubeConnectionDetails(connection);
  }
};

const getYoutubeConnectionDetails = async ({ user_id, expires_at, refresh_token, token, type }: DbUserConnection) => {
  token = decrypt(token);
  refresh_token = decrypt(refresh_token);

  const resp = await googleApi.getYoutubeChannel(token, user_id);

  // TODO - handle quota exceeded;
  if (resp.hasError) {
    return;
  }

  const channel = resp.success;

  const connection: ConnectionWithUserData = {
    displayName: channel.snippet.title,
    profileImageUrl: channel.snippet.thumbnails.default.url,
    refreshToken: refresh_token,
    token: token,
    type: type,
    userId: user_id,
    expiresInMs: expires_at - Date.now()
  };

  return connection;
};

const getTiktokConnectionDetails = async ({ user_id, expires_at, refresh_token, token, type }: DbUserConnection) => {
  token = decrypt(token);
  refresh_token = decrypt(refresh_token);

  const userData = await TikTokApi.getUserInfo(token);
  if (!userData.success) return;

  const connection:ConnectionWithUserData = {
    displayName: userData.success.display_name,
    profileImageUrl: userData.success.avatar_url,
    refreshToken: refresh_token,
    token: token,
    type: type,
    userId: user_id,
    expiresInMs: expires_at - Date.now()
  };

  return connection;
};

const getTwitchConnectionDetails = async ({ user_id, expires_at, refresh_token, token, type }: DbUserConnection, clientId: string) => {
  token = decrypt(token);
  refresh_token = decrypt(refresh_token);

  const userInfoResponse = await TwitchApi.getUserInfo(user_id, token, clientId);
  if (userInfoResponse.hasError) return;

  const user = userInfoResponse.user;
  if (!user) return;

  const connection: ConnectionWithUserData = {
    displayName: user.display_name,
    profileImageUrl: user.profile_image_url,
    refreshToken: refresh_token,
    token: token,
    type: type,
    userId: user_id,
    expiresInMs: expires_at - Date.now()
  };

  return connection;
};

export const userConnectionsHandler = async (appId: string, userId: number)
  : Promise<HandlerApiResult<ConnectionWithUserData[]>> => {

  const user = await getUser(userId, appId);
  if (!user)
    return HandlerApiResult.Error(404, `User ${userId} not found`);

  const dbConnections = await getUserConnections(user.id);

  const connectionsWithUserData = (await Promise
    .all(dbConnections.map((connection) => parseConnection(appId, connection))))
    .filter(c => c != undefined);

  return HandlerApiResult.Success(200, connectionsWithUserData);
};
