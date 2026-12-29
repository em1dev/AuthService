import { TikTokApi } from '../../../../api/tiktokApi';
import { logger } from '../../../../logger';
import { ProviderAuthResult } from './types';

export const handleTikTokAuth = async (code: string, clientId: string, clientSecret: string, redirectUrl: string): Promise<ProviderAuthResult | null> => {
  const authenticationResult = await TikTokApi.authenticateWithCode(code, clientId, clientSecret, redirectUrl);
  if (authenticationResult.error !== undefined) {
    logger.info(authenticationResult, 'error authenticating with tiktok');
    return null;
  }

  const { access_token, refresh_token, open_id, expires_in } = authenticationResult.success;

  const userInfoResp = await TikTokApi.getUserInfo(access_token);
  if (userInfoResp.error !== undefined) {
    logger.error(userInfoResp, 'Unable to get user information after authentication');
    return null;
  }

  const { username, display_name, avatar_url } = userInfoResp.success;

  return {
    refreshToken: refresh_token,
    accessToken: access_token,
    expiresIn: expires_in,
    login: username,
    userId: open_id,
    displayName: display_name,
    profileImageUrl: avatar_url
  };
};
