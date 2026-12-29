import { TikTokApi } from '../../../../api/tiktokApi';
import { logger } from '../../../../logger';
import { ConnectionTokenResult } from './types';


export const handleTiktokToken = async (
  code: string,
  clientId: string,
  clientSecret: string,
  redirectUrl: string
): Promise<ConnectionTokenResult | undefined> => {
  const authResp = await TikTokApi.authenticateWithCode(code, clientId, clientSecret, redirectUrl);

  if (authResp.error !== undefined) {
    logger.error(authResp);
    return;
  }

  const token = authResp.success.access_token;
  const userResp = await TikTokApi.getUserInfo(token);

  if (userResp.error !== undefined) {
    logger.error(userResp);
    return;
  }

  return {
    refreshToken: authResp.success.refresh_token,
    token,
    userId: authResp.success.open_id,
    expiresIn: authResp.success.expires_in,
    displayName: userResp.success.display_name,
    profileImageUrl: userResp.success.display_name
  };
};
