import { googleApi } from '../../../../api/googleApi';
import { logger } from '../../../../logger';
import { ConnectionTokenResult } from './types';


export const handleYoutubeToken = async (
  code: string,
  clientId: string,
  clientSecret: string,
  redirectUrl: string
): Promise<ConnectionTokenResult | undefined> => {
  const tokens = await googleApi.authenticateCode(code, clientId, clientSecret, redirectUrl);
  if (!tokens) return;

  if (!tokens.refresh_token) {
    // api only return refresh token the first time we authenticate
    // to get another one we need to revoke connection and reconnect
    await googleApi.revokeToken(tokens.access_token);
    return;
  }

  const channelResp = await googleApi.getYoutubeChannel(tokens.access_token);
  if (channelResp.hasError) {
    switch (channelResp.error) {
    case 'NotFound':
      logger.info('Authenticated user does not have a youtube channel');
      break;
    case 'QuotaExceeded':
      logger.info('Youtube quota exceeded!');
      break;
    case 'BadRequest':
      logger.info('Youtube API error');
      break;
    }

    // revoke to avoid locking the connection on next connection
    // as refresh token can only be fetched once
    await googleApi.revokeToken(tokens.access_token);
    return;
  }

  return {
    expiresIn: tokens.expires_in,
    refreshToken: tokens.refresh_token,
    token: tokens.access_token,
    userId: channelResp.success.id,
    displayName: channelResp.success.snippet.title,
    profileImageUrl: channelResp.success.snippet.thumbnails.default.url,
  };
};
