import { TwitchApi } from '../../../../api/twitchApi';
import { logger } from '../../../../logger';
import { ConnectionTokenResult } from './types';


export const handleTwitchToken = async (
  code: string,
  clientId: string,
  clientSecret: string,
  redirectUrl: string
): Promise<ConnectionTokenResult | undefined> => {
  const authResp = await TwitchApi.authenticateCode(code, clientId, clientSecret, redirectUrl);

  if (authResp.error) {
    logger.error(authResp);
    return;
  }

  const token = authResp.success.access_token;

  const verifyResp = await TwitchApi.verifyToken(token);
  if (verifyResp.error){
    logger.error(verifyResp);
    return;
  }

  const userInfo = await TwitchApi.getUserInfo(verifyResp.success.user_id, token, clientId);
  if (userInfo.hasError || !userInfo.user) {
    logger.error('Unable to get user info after connection success');
    return;
  };

  return {
    expiresIn: authResp.success.expires_in,
    refreshToken: authResp.success.refresh_token,
    token: authResp.success.access_token,
    userId: verifyResp.success.user_id,
    displayName: userInfo.user.display_name,
    profileImageUrl: userInfo.user.profile_image_url
  };
};
